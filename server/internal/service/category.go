package service

import (
	"github.com/huanglianjing/blog/server/internal/model"
)

// CategoryService 承载分类相关的业务逻辑。
type CategoryService struct {
	articleSvc *ArticleService
}

// NewCategoryService 构造 CategoryService。
func NewCategoryService() *CategoryService {
	return &CategoryService{articleSvc: NewArticleService()}
}

// CategoryRecentSize 是分类概览中每个分类附带的最近文章篇数。
const CategoryRecentSize = 3

// CategoryOverviewItem 是分类概览中的一个分类：文章数、最近更新日期与最近几篇文章。
type CategoryOverviewItem struct {
	Name       string                        `json:"name"`
	Count      int64                         `json:"count"`
	LatestDate string                        `json:"latest_date"`
	Recent     []model.CategoryRecentArticle `json:"recent"`
}

// CategoryOverviewResult 是分类概览接口的返回结构。
type CategoryOverviewResult struct {
	List []CategoryOverviewItem `json:"list"`
}

// Overview 返回所有分类及其文章数（按文章数、最新文章日期降序，再按分类名升序），每个分类附带最近 CategoryRecentSize 篇文章。
func (s *CategoryService) Overview() (*CategoryOverviewResult, error) {
	counts, err := model.ListCategoriesWithCount()
	if err != nil {
		return nil, err
	}
	recents, err := model.ListRecentArticlesPerCategory(CategoryRecentSize)
	if err != nil {
		return nil, err
	}

	byName := make(map[string][]model.CategoryRecentArticle, len(counts))
	for _, r := range recents {
		byName[r.CategoryName] = append(byName[r.CategoryName], r)
	}

	list := make([]CategoryOverviewItem, 0, len(counts))
	for _, c := range counts {
		item := CategoryOverviewItem{Name: c.Name, Count: c.Count, Recent: byName[c.Name]}
		if item.Recent == nil {
			item.Recent = make([]model.CategoryRecentArticle, 0)
		} else {
			// recent 已按日期倒序，第一篇即该分类最近更新日期。
			item.LatestDate = item.Recent[0].Date
		}
		list = append(list, item)
	}
	return &CategoryOverviewResult{List: list}, nil
}

// List 按分类名分页返回文章（日期倒序，每页 PageSize 条），分类不存在时返回 (nil, nil)。
func (s *CategoryService) List(name string, page int) (*ArticleListResult, error) {
	if page < 0 {
		page = 0
	}

	category, err := model.GetCategoryByName(name)
	if err != nil {
		return nil, err
	}
	if category == nil {
		return nil, nil
	}

	total, err := model.CountArticlesByCategory(category.ID)
	if err != nil {
		return nil, err
	}
	totalPages := int((total + int64(PageSize) - 1) / int64(PageSize))

	articles, err := model.ListArticlesByCategory(category.ID, page*PageSize, PageSize)
	if err != nil {
		return nil, err
	}
	if err := s.articleSvc.enrichArticles(articles); err != nil {
		return nil, err
	}
	return &ArticleListResult{List: articles, TotalPages: totalPages}, nil
}

// CoverPath 返回分类配图 svg 的绝对路径，分类不存在或没有配图时返回空串。
func (s *CategoryService) CoverPath(name string) (string, error) {
	category, err := model.GetCategoryByName(name)
	if err != nil || category == nil {
		return "", err
	}
	return category.CoverPath, nil
}
