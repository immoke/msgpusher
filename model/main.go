package model

import (
	"gorm.io/driver/mysql"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"msgpusher/common"
	"os"
)

var DB *gorm.DB

func createRootAccountIfNeed() error {
	var user User
	//if user.Status != common.UserStatusEnabled {
	if err := DB.First(&user).Error; err != nil {
		common.SysLog("no user exists, create a root user for you: username is root, password is 123456")
		hashedPassword, err := common.Password2Hash("123456")
		if err != nil {
			return err
		}
		rootUser := User{
			Username:    "root",
			Password:    hashedPassword,
			Role:        common.RoleRootUser,
			Status:      common.UserStatusEnabled,
			DisplayName: "Root User",
		}
		DB.Create(&rootUser)
	}
	return nil
}

func CountTable(tableName string) (num int64) {
	DB.Table(tableName).Count(&num)
	return
}

func InitDB() (err error) {
	var db *gorm.DB
	if os.Getenv("SQL_DSN") != "" {
		// Use MySQL
		db, err = gorm.Open(mysql.Open(os.Getenv("SQL_DSN")), &gorm.Config{
			PrepareStmt: true, // precompile SQL
		})
	} else {
		// Use SQLite
		db, err = gorm.Open(sqlite.Open(common.SQLitePath), &gorm.Config{
			PrepareStmt: true, // precompile SQL
		})
		common.SysLog("SQL_DSN not set, using SQLite as database")
	}
	if err == nil {
		DB = db
		err := db.AutoMigrate(&User{})
		if err != nil {
			return err
		}
		err = db.AutoMigrate(&Option{})
		if err != nil {
			return err
		}
		err = db.AutoMigrate(&Message{})
		if err != nil {
			return err
		}
		if err := migrateDeliveryTables(db); err != nil {
			return err
		}
		err = createRootAccountIfNeed()
		return err
	} else {
		common.FatalLog(err)
	}
	return err
}

func migrateDeliveryTables(db *gorm.DB) error {
	m := db.Migrator()
	if db.Dialector.Name() == "sqlite" {
		// SQLite ignores VARCHAR widths. Preserve existing tables and their indexes
		// instead of rebuilding them just to widen name and channel fields.
		for _, table := range []struct {
			model     interface{}
			additions []string
		}{
			{&Channel{}, []string{"Token"}},
			{&Webhook{}, []string{"Description", "LastSentTime"}},
		} {
			if !m.HasTable(table.model) {
				if err := db.AutoMigrate(table.model); err != nil {
					return err
				}
				continue
			}
			for _, field := range table.additions {
				if !m.HasColumn(table.model, field) {
					if err := m.AddColumn(table.model, field); err != nil {
						return err
					}
				}
			}
		}
		return nil
	}
	// MySQL cannot keep the old full-column varchar index on a LONGTEXT name.
	if m.HasIndex(&Webhook{}, "idx_webhooks_name") {
		if err := m.DropIndex(&Webhook{}, "idx_webhooks_name"); err != nil {
			return err
		}
	}
	return db.AutoMigrate(&Channel{}, &Webhook{})
}

func CloseDB() error {
	sqlDB, err := DB.DB()
	if err != nil {
		return err
	}
	err = sqlDB.Close()
	return err
}
