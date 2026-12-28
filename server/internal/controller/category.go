package controller

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/huanglianjing/blog/server/internal/common"
	"github.com/huanglianjing/blog/server/internal/service"
)

// CategoryController 处理分类相关的 HTTP 请求。
type CategoryController struct {
	svc *service.CategoryService
}

// NewCategoryController 构造 CategoryController。
func NewCategoryController() *CategoryController {
	return &CategoryController{svc: service.NewCategoryService()}
}

// Overview 处理 GET /category/overview，返回各分类及其文章数（按文章数、最新文章日期降序，再按分类名升序）、最近更新日期与最近几篇文章。
func (c *CategoryController) Overview(ctx *gin.Context) {
	result, err := c.svc.Overview()
	if err != nil {
		common.Fail(ctx, 1, err.Error())
		return
	}
	common.OK(ctx, result)
}

// List 处理 GET /category/list，按分类名 name 分页返回文章（page 从 0 开始，缺省或非法按 0）。
func (c *CategoryController) List(ctx *gin.Context) {
	name := ctx.Query("name")
	if name == "" {
		common.Fail(ctx, 1, "缺少参数 name")
		return
	}

	page, err := strconv.Atoi(ctx.DefaultQuery("page", "0"))
	if err != nil || page < 0 {
		page = 0
	}

	result, err := c.svc.List(name, page)
	if err != nil {
		common.Fail(ctx, 1, err.Error())
		return
	}
	if result == nil {
		common.Fail(ctx, 2, "分类不存在")
		return
	}
	common.OK(ctx, result)
}

// Cover 处理 GET /category/cover，成功时直接返回分类配图的 svg 文件内容（不套统一响应结构）。
func (c *CategoryController) Cover(ctx *gin.Context) {
	name := ctx.Query("name")
	if name == "" {
		common.Fail(ctx, 1, "缺少参数 name")
		return
	}

	path, err := c.svc.CoverPath(name)
	if err != nil {
		common.Fail(ctx, 1, err.Error())
		return
	}
	if path == "" {
		common.Fail(ctx, 2, "分类配图不存在")
		return
	}
	// 允许浏览器缓存，但每次都用 Last-Modified 校验，换图后立即生效。
	ctx.Header("Cache-Control", "no-cache")
	ctx.Header("Content-Type", "image/svg+xml")
	ctx.File(path)
}
