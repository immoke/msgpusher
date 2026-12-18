package channel

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"msgpusher/model"
)

func TestCorpPayloads(t *testing.T) {
	for _, tc := range []struct {
		kind, content, description, to, expected string
	}{
		{model.TypeCorpText, "**原文**\n第二行", "摘要", "a|b", `{"msgtype":"text","text":{"content":"**原文**\n第二行","mentioned_list":["a","b"]}}`},
		{model.TypeCorpText, "", "摘要", "", `{"msgtype":"text","text":{"content":"摘要"}}`},
		{model.TypeCorpText, "", "", "", `{"msgtype":"text","text":{"content":"标题"}}`},
		{model.TypeCorp, "**原文**", "摘要", "", `{"msgtype":"markdown","markdown":{"content":"**原文**"}}`},
		{model.TypeCorp, "", "摘要", "", `{"msgtype":"text","text":{"content":"摘要"}}`},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var got, want map[string]interface{}
				if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
					t.Error(err)
				}
				if err := json.Unmarshal([]byte(tc.expected), &want); err != nil {
					t.Error(err)
				}
				if r.Method != "POST" || !reflect.DeepEqual(got, want) {
					t.Errorf("got %v, want %v", got, want)
				}
				w.Write([]byte(`{"errcode":0}`))
			}))
			defer server.Close()
			msg := model.Message{Content: tc.content, Description: tc.description, Title: "标题", To: tc.to}
			if err := SendMessage(&msg, &model.User{}, &model.Channel{Type: tc.kind, URL: server.URL}); err != nil {
				t.Fatal(err)
			}
		})
	}
}
