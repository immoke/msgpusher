package model

import (
	"strings"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ListOptions struct {
	Keyword string
	Offset  int
	Limit   int
	Sort    string
	Desc    bool
}

// fields and searchable are fixed by the model. Only the search value comes from the request.
func (opts ListOptions) find(db *gorm.DB, userID int, dest interface{}, fields, searchable []string) (int64, error) {
	db = db.Model(dest).Where("user_id = ?", userID)
	if opts.Keyword != "" {
		// INSTR treats %, _ and backslashes literally on both SQLite and MySQL.
		filters := []string{"INSTR(CAST(id AS CHAR), ?) > 0"}
		args := []interface{}{opts.Keyword}
		for _, column := range searchable {
			filters = append(filters, "INSTR(LOWER("+column+"), LOWER(?)) > 0")
			args = append(args, opts.Keyword)
		}
		db = db.Where("("+strings.Join(filters, " OR ")+")", args...)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return 0, err
	}
	for _, column := range fields {
		if opts.Sort == column {
			db = db.Order(clause.OrderByColumn{Column: clause.Column{Name: column}, Desc: opts.Desc})
			break
		}
	}
	err := db.Select(fields).Order("id DESC").Limit(opts.Limit).Offset(opts.Offset).Find(dest).Error
	return total, err
}

func ListMessages(userID int, options ListOptions) ([]*Message, int64, error) {
	var items []*Message
	total, err := options.find(DB, userID, &items,
		[]string{"id", "title", "channel", "timestamp", "status"},
		[]string{"title", "description", "content", "channel"})
	return items, total, err
}

func ListChannels(userID int, options ListOptions) ([]*Channel, int64, error) {
	var items []*Channel
	total, err := options.find(DB, userID, &items,
		[]string{"id", "name", "description", "type", "status", "created_time"},
		[]string{"name", "description", "type"})
	return items, total, err
}

func ListWebhooks(userID int, options ListOptions) ([]*Webhook, int64, error) {
	var items []*Webhook
	total, err := options.find(DB, userID, &items,
		[]string{"id", "name", "description", "link", "channel", "status", "created_time", "last_sent_time"},
		[]string{"name", "description", "link", "channel"})
	return items, total, err
}
