package model

import (
	"errors"

	"gorm.io/gorm"

	"github.com/huanglianjing/blog/server/internal/common"
)

// Category 分类表
type Category struct {
	ID   int64  `json:"id"    gorm:"column:id;primaryKey;autoIncrement"`
	Name string `json:"name" gorm:"column:name;type:text;not null;default:''"`
	// CoverPath 是配图 svg 的绝对路径，由 article_converter 写入，不返回给前端。
	CoverPath string `json:"-" gorm:"column:cover_path;type:text;not null;default:''"`
}

// TableName 表名
func (Category) TableName() string {
	return "category"
}

// CategoryCount 分类及其包含的文章数，用于分类概览。
type CategoryCount struct {
	Name  string `json:"name"`
	Count int64  `json:"count"`
}

// ListCategoriesByIDs 按 id 批量查询分类。
func ListCategoriesByIDs(ids []int64) ([]Category, error) {
	categories := make([]Category, 0)
	if len(ids) == 0 {
		return categories, nil
	}
	if err := DB.Where("id IN ?", ids).Find(&categories).Error; err != nil {
		return nil, err
	}
	return categories, nil
}

// GetCategoryByName 按名称查询单个分类，未找到返回 (nil, nil)。
func GetCategoryByName(name string) (*Category, error) {
	var category Category
	err := DB.Where("name = ?", name).First(&category).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &category, nil
}

// ListCategoriesWithCount 统计各分类的文章数，没有文章的分类不出现。
// 按文章数降序，相同时按最新一篇文章的日期降序，再相同时按分类名升序。
func ListCategoriesWithCount() ([]CategoryCount, error) {
	result := make([]CategoryCount, 0)
	err := DB.Model(&Article{}).
		Select("category.name AS name, COUNT(article.id) AS count").
		Joins("JOIN category ON category.id = article.category_id").
		Group("category.id").
		Order("count DESC, MAX(article.date) DESC, category.name ASC").
		Scan(&result).Error
	if err != nil {
		return nil, err
	}
	return result, nil
}

// SearchCategoriesWithCount 按分类名子串匹配返回分类及文章数（文章数降序），没有文章的分类不出现。
func SearchCategoriesWithCount(keyword string) ([]CategoryCount, error) {
	result := make([]CategoryCount, 0)
	err := DB.Model(&Article{}).
		Select("category.name AS name, COUNT(article.id) AS count").
		Joins("JOIN category ON category.id = article.category_id").
		Where(`category.name LIKE ? ESCAPE '\'`, common.LikePattern(keyword)).
		Group("category.id").
		Order("count DESC, category.name ASC").
		Scan(&result).Error
	if err != nil {
		return nil, err
	}
	return result, nil
}

// CategoryRecentArticle 是分类概览里每个分类下的一篇最近文章，只含展示需要的字段。
type CategoryRecentArticle struct {
	CategoryName string `json:"-"`
	Title        string `json:"title"`
	Date         string `json:"date"`
}

// ListRecentArticlesPerCategory 返回每个分类下日期最新的至多 limit 篇文章，
// 结果按分类名、再按日期倒序排列。用窗口函数一次查完，避免按分类逐个查询。
func ListRecentArticlesPerCategory(limit int) ([]CategoryRecentArticle, error) {
	result := make([]CategoryRecentArticle, 0)
	err := DB.Raw(`
		SELECT category_name, title, date FROM (
			SELECT category.name AS category_name, article.title AS title, article.date AS date,
				ROW_NUMBER() OVER (
					PARTITION BY article.category_id ORDER BY article.date DESC, article.id DESC
				) AS rn
			FROM article JOIN category ON category.id = article.category_id
		) WHERE rn <= ?
		ORDER BY category_name, rn`, limit).
		Scan(&result).Error
	if err != nil {
		return nil, err
	}
	return result, nil
}
