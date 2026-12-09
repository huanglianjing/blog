package model

import "gorm.io/gorm"

// SyncBlogData 在一个事务内清空各表再写入传入数据（全量重建），各切片的 id（含关联表）需调用方分配好。
func SyncBlogData(categories []Category, tags []Tag, articles []Article, relations []ArticleTag) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		// 清空旧数据（顺序：先删关联表，再删主表）。
		for _, table := range []string{"article_tag", "article", "tag", "category"} {
			if err := tx.Exec("DELETE FROM " + table).Error; err != nil {
				return err
			}
		}

		// 写入新数据。
		if len(categories) > 0 {
			if err := tx.Create(&categories).Error; err != nil {
				return err
			}
		}
		if len(tags) > 0 {
			if err := tx.Create(&tags).Error; err != nil {
				return err
			}
		}
		if len(articles) > 0 {
			if err := tx.Create(&articles).Error; err != nil {
				return err
			}
		}
		if len(relations) > 0 {
			if err := tx.Create(&relations).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
