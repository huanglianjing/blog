package router

import (
	"github.com/gin-gonic/gin"

	"github.com/huanglianjing/blog/server/internal/controller"
)

// New 构造并注册所有路由。
func New() *gin.Engine {
	engine := gin.Default()

	articleCtrl := controller.NewArticleController()
	categoryCtrl := controller.NewCategoryController()
	tagCtrl := controller.NewTagController()
	searchCtrl := controller.NewSearchController()

	api := engine.Group("/api")

	article := api.Group("/article")
	{
		article.GET("/list", articleCtrl.List)
		article.GET("/recent", articleCtrl.Recent)
		article.GET("/monthly", articleCtrl.Monthly)
		article.GET("/detail", articleCtrl.Detail)
	}

	category := api.Group("/category")
	{
		category.GET("/overview", categoryCtrl.Overview)
		category.GET("/list", categoryCtrl.List)
		category.GET("/cover", categoryCtrl.Cover)
	}

	tag := api.Group("/tag")
	{
		tag.GET("/overview", tagCtrl.Overview)
		tag.GET("/list", tagCtrl.List)
	}

	search := api.Group("/search")
	{
		search.GET("/overview", searchCtrl.Overview)
		search.GET("/list", searchCtrl.List)
	}

	return engine
}
