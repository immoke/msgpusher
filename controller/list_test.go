package controller

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"msgpusher/common"
	"msgpusher/model"
)

func testDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	model.DB = db
	t.Cleanup(func() { model.CloseDB() })
	if err = db.AutoMigrate(&model.User{}, &model.Channel{}, &model.Message{}, &model.Webhook{}); err != nil {
		t.Fatal(err)
	}
	return db
}

type result struct {
	Success bool
	Message string
	Total   int
	Data    []map[string]interface{}
}

func request(t *testing.T, handler gin.HandlerFunc, method, query, body string) result {
	t.Helper()
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Set("id", 1)
	c.Params = gin.Params{{Key: "link", Value: "hook-link"}}
	c.Request = httptest.NewRequest(method, "/?"+query, strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	handler(c)
	var resp result
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestScopedSearchAndPagination(t *testing.T) {
	db := testDatabase(t)
	for i := 1; i <= 22; i++ {
		user := 1
		if i == 22 {
			user = 2
		}
		name := fmt.Sprintf("test%02d", i)
		note := "前缀 A&b+#%_ 备注 后缀"
		for _, row := range []interface{}{
			&model.Channel{UserId: user, Name: name, Description: note, Type: "corp_text", Secret: "sensitive"},
			&model.Webhook{UserId: user, Name: name, Description: note, Link: "link-" + name, Channel: "测试通道"},
			&model.Message{UserId: user, Title: name, Content: note, Channel: "测试通道", Link: name},
		} {
			if err := db.Create(row).Error; err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, handler := range []gin.HandlerFunc{GetUserMessages, GetAllChannels, GetAllWebhooks} {
		for _, keyword := range []string{"", "a&B+#%_", "备注", "st0"} {
			res := request(t, handler, "GET", "keyword="+url.QueryEscape(keyword)+"&page_size=20", "")
			expected := 21
			if keyword == "st0" {
				expected = 9
			}
			if !res.Success || res.Total != expected || len(res.Data) != minInt(expected, 20) || res.Data[0]["id"] != float64(expected) || res.Data[0]["secret"] == "sensitive" {
				t.Fatalf("keyword %q: %+v", keyword, res)
			}
		}
		for _, n := range []int{10, 20, 30, 50, 100, 300, 500} {
			res := request(t, handler, "GET", fmt.Sprintf("page_size=%d&order=asc&sort=id", n), "")
			if !res.Success || len(res.Data) != minInt(n, 21) || res.Data[0]["id"] != float64(1) {
				t.Fatalf("size %d: %+v", n, res)
			}
		}
		res := request(t, handler, "GET", "keyword=备注&page_size=20&p=1", "")
		if len(res.Data) != 1 || res.Data[0]["id"] != float64(1) {
			t.Fatalf("page 2: %+v", res)
		}
		res = request(t, handler, "GET", "page_size=9999&p=-1&sort=invalid", "")
		if len(res.Data) != 10 || res.Data[0]["id"] != float64(21) {
			t.Fatal(res)
		}
		if res = request(t, handler, "GET", "keyword=Z%25_", ""); res.Total != 0 {
			t.Fatal(res)
		}
	}
	res := request(t, GetAllWebhooks, "GET", "keyword="+url.QueryEscape("https://example.org/webhook/link-test11"), "")
	if res.Total != 1 || res.Data[0]["id"] != float64(11) {
		t.Fatal(res)
	}
	if res = request(t, GetAllChannels, "GET", "brief=true", ""); len(res.Data) != 21 {
		t.Fatal(res)
	}
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func TestLongNotes(t *testing.T) {
	testDatabase(t)
	note := strings.Repeat("多行备注\n", 20000)
	for _, pair := range [][2]gin.HandlerFunc{{AddChannel, GetAllChannels}, {AddWebhook, GetAllWebhooks}} {
		data, _ := json.Marshal(gin.H{"name": strings.Repeat("示例", 20), "description": note, "type": "none", "last_sent_time": 123})
		if res := request(t, pair[0], "POST", "", string(data)); !res.Success {
			t.Fatal(res.Message)
		}
		res := request(t, pair[1], "GET", "", "")
		if len(res.Data) != 1 || res.Data[0]["description"] != note || res.Data[0]["last_sent_time"] == float64(123) {
			t.Fatal("notes changed or client-provided time accepted")
		}
	}
}

func TestWebhookSuccessOnly(t *testing.T) {
	db := testDatabase(t)
	receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/fail" {
			fmt.Fprint(w, `{"errcode":40001,"errmsg":"rejected"}`)
			return
		}
		fmt.Fprint(w, `{"errcode":0}`)
	}))
	defer receiver.Close()
	webhook := model.Webhook{UserId: 1, Link: "hook-link", Name: "active", Channel: "robot", ExtractRule: "{}", ConstructRule: `{"content":"test"}`}
	ch := model.Channel{UserId: 1, Name: "robot", Type: model.TypeCorpText, URL: receiver.URL + "/fail"}
	for _, row := range []interface{}{&model.User{Username: "user", Status: common.UserStatusEnabled}, &ch, &webhook, &model.Webhook{UserId: 1, Link: "idle", Name: "idle"}} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	send := func(success bool) int64 {
		t.Helper()
		res := request(t, TriggerWebhook, "POST", "", "{}")
		if res.Success != success {
			t.Fatalf("got %+v", res)
		}
		saved, err := model.GetWebhookById(webhook.Id, 1)
		if err != nil {
			t.Fatal(err)
		}
		return saved.LastSentTime
	}
	if send(false) != 0 {
		t.Fatal("failure recorded")
	}
	if err := db.Model(&ch).Update("url", receiver.URL).Error; err != nil {
		t.Fatal(err)
	}
	ts := send(true)
	if ts <= 0 {
		t.Fatal("success missing")
	}
	if err := webhook.RecordSent(ts - 100); err != nil {
		t.Fatal(err)
	}
	if err := webhook.Update(); err != nil {
		t.Fatal(err)
	}
	if err := db.Model(&ch).Update("status", common.ChannelStatusDisabled).Error; err != nil {
		t.Fatal(err)
	}
	if send(false) != ts {
		t.Fatal("previous time changed")
	}
	res := request(t, GetAllWebhooks, "GET", "sort=last_sent_time&order=asc", "")
	if len(res.Data) != 2 || res.Data[0]["name"] != "idle" || res.Data[0]["last_sent_time"] != float64(0) {
		t.Fatal(res)
	}
}
