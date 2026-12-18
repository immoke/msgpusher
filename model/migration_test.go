package model

import (
	"path/filepath"
	"testing"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"msgpusher/common"
)

func TestUpgradeExistingWebhook(t *testing.T) {
	t.Setenv("SQL_DSN", "")
	oldPath := common.SQLitePath
	t.Cleanup(func() { common.SQLitePath = oldPath })
	common.SQLitePath = filepath.Join(t.TempDir(), "message-pusher.db")
	db, err := gorm.Open(sqlite.Open(common.SQLitePath), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{
		"CREATE TABLE webhooks (id integer PRIMARY KEY, user_id integer, name varchar(32), status integer DEFAULT 1, link char(32), created_time bigint, extract_rule text NOT NULL, construct_rule text NOT NULL, channel varchar(32) NOT NULL)",
		"CREATE INDEX idx_webhooks_name ON webhooks(name)",
		"CREATE TABLE channels (id integer PRIMARY KEY, user_id integer, name varchar(32), description text, type varchar(32), status integer DEFAULT 1, secret text, app_id text, account_id text, url text, other text, created_time bigint)",
		"CREATE UNIQUE INDEX name_user_id ON channels(user_id,name)",
		"INSERT INTO channels (id,user_id,name,description,type) VALUES (1,1,'robot','保留','corp')",
		"INSERT INTO webhooks VALUES (1,1,'接口',1,'existing',123,'{}','{}','robot')",
	} {
		if err = db.Exec(sql).Error; err != nil {
			t.Fatal(err)
		}
	}
	conn, _ := db.DB()
	conn.Close()
	for i := int64(0); i < 2; i++ {
		if err = InitDB(); err != nil {
			t.Fatal(err)
		}
		ch, err := GetChannelByName("robot", 1)
		if err != nil || ch.Description != "保留" || !DB.Migrator().HasColumn(&Channel{}, "Token") || !DB.Migrator().HasIndex(&Channel{}, "name_user_id") {
			t.Fatalf("lost existing channel: %+v, %v", ch, err)
		}
		item, err := GetWebhookByLink("existing")
		if err != nil || item.Name != "接口" || item.Channel != "robot" || item.LastSentTime != i*1000 {
			t.Fatalf("upgrade %d: %+v, %v", i, item, err)
		}
		if err = item.RecordSent(1000); err != nil {
			t.Fatal(err)
		}
		if err = CloseDB(); err != nil {
			t.Fatal(err)
		}
	}
}
