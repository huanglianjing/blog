// Command article_converter 扫描博客源目录，将各分类子目录下 meta.yaml 中登记
// 且 markdown 文件真实存在的文章转换为 html，按「分类/文章.html」的结构
// 输出到目标目录（并清理目录内本次未生成的残留文件），同时把分类、标签、
// 文章信息全量写入 sqlite（清理旧数据）。
//
// 每个分类目录须有配图 cover.svg，会一并复制到「分类/cover.svg」；
// 缺少配图的分类整个跳过，分类及其文章都不生成。
//
// 另可顺带生成 sitemap.xml（给搜索引擎收录用），需同时指定输出路径与配置文件
// （站点根地址取配置的 site.base_url）。
//
// 用法:
//
//	article_converter -src <源目录> -out <html输出目录> -db <sqlite文件>
//	    [-sitemap <sitemap.xml 输出路径> -c <配置文件>]
package main

import (
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/goccy/go-yaml"

	"github.com/huanglianjing/blog/server/internal/common"
	"github.com/huanglianjing/blog/server/internal/model"
)

// coverFile 是分类配图的文件名，位于各分类源目录下，输出时保持同名。
const coverFile = "cover.svg"

// metaCategory 是一个分类（名称即源目录下的一级子目录名）及其 meta.yaml 登记的文章。
type metaCategory struct {
	Category string
	Files    []metaFile
}

// metaFile 对应 meta.yaml 中一篇文章的元信息。
type metaFile struct {
	Title string   `yaml:"title"`
	Date  string   `yaml:"date"`
	Tags  []string `yaml:"tags"`
}

func main() {
	var (
		srcDir      = flag.String("src", "", "博客源目录（内含各分类子目录，每个子目录含 meta.yaml 与 cover.svg）")
		outDir      = flag.String("out", "", "html 输出目录")
		dbPath      = flag.String("db", "", "sqlite 数据库文件路径")
		sitemapPath = flag.String("sitemap", "", "sitemap.xml 输出路径（可选，需同时指定 -c）")
		cfgPath     = flag.String("c", "", "配置文件路径（生成 sitemap 时用其 site.base_url）")
	)
	flag.Parse()

	if *srcDir == "" || *outDir == "" || *dbPath == "" {
		fmt.Fprintln(os.Stderr, "用法: article_converter -src <源目录> -out <html输出目录> -db <sqlite文件> [-sitemap <输出路径> -c <配置文件>]")
		flag.PrintDefaults()
		os.Exit(2)
	}
	if *sitemapPath != "" && *cfgPath == "" {
		fmt.Fprintln(os.Stderr, "生成 sitemap 需要用 -c 指定配置文件（取其 site.base_url）")
		os.Exit(2)
	}

	// sitemap 的站点根地址来自配置文件，未指定 -sitemap 时不需要读配置。
	var baseURL string
	if *sitemapPath != "" {
		cfg, err := common.LoadConfig(*cfgPath)
		if err != nil {
			log.Fatalf("load config: %v", err)
		}
		if strings.TrimSpace(cfg.Site.BaseURL) == "" {
			log.Fatalf("配置文件 %s 缺少 site.base_url，无法生成 sitemap", *cfgPath)
		}
		baseURL = cfg.Site.BaseURL
	}

	if err := run(*srcDir, *outDir, *dbPath, *sitemapPath, baseURL); err != nil {
		log.Fatalf("转换失败: %v", err)
	}
}

func run(srcDir, outDir, dbPath, sitemapPath, baseURL string) error {
	// 1. 扫描各分类子目录，读取其中的 meta.yaml。
	metas, err := loadMeta(srcDir)
	if err != nil {
		return err
	}

	// 2. 初始化数据库（建表）。
	if err := model.InitDB(dbPath); err != nil {
		return fmt.Errorf("init db: %w", err)
	}

	// 3. 遍历 meta，转换存在的 markdown，收集要写库的数据。
	b := newBuilder()
	converted := 0
	var (
		missing  []string // meta.yaml 有登记但 md 文件不存在
		unlisted []string // md 文件存在但 meta.yaml 未登记
		noCover  []string // 缺少配图而整个跳过的分类
	)
	keep := make(map[string]bool) // 本次生成的文件的绝对路径，供清理残留时保留
	for _, mc := range metas {
		// 没有配图的分类整个跳过，不写库也不转换文章；以前生成过的文件由后面的清理步骤删除。
		coverPath, err := copyCover(srcDir, outDir, mc.Category)
		if errors.Is(err, os.ErrNotExist) {
			noCover = append(noCover, mc.Category)
			continue
		}
		if err != nil {
			return err
		}
		keep[coverPath] = true
		categoryID := b.categoryID(mc.Category, coverPath)

		// 该分类目录下实际存在的 md 文件，用于反查未登记的文章。
		mdTitles, err := listMarkdownTitles(filepath.Join(srcDir, mc.Category))
		if err != nil {
			return err
		}
		listed := make(map[string]bool, len(mc.Files))

		for _, mf := range mc.Files {
			listed[mf.Title] = true
			srcPath := filepath.Join(srcDir, mc.Category, mf.Title+".md")
			if _, statErr := os.Stat(srcPath); statErr != nil {
				// meta 有记录但 md 文件不存在，跳过。
				missing = append(missing, filepath.Join(mc.Category, mf.Title+".md"))
				continue
			}

			// 转换 html，输出到 out/分类/标题.html，保留一级分类目录。
			relPath := filepath.Join(mc.Category, mf.Title+".html")
			dstPath := filepath.Join(outDir, relPath)
			if err := os.MkdirAll(filepath.Dir(dstPath), 0755); err != nil {
				return fmt.Errorf("create out dir: %w", err)
			}
			htmlContent, err := common.MarkdownFileToHTMLFile(srcPath, dstPath)
			if err != nil {
				return fmt.Errorf("convert %q: %w", srcPath, err)
			}

			// db 中 path 存 html 文件的绝对路径，便于服务端直接读取。
			absPath, err := filepath.Abs(dstPath)
			if err != nil {
				return fmt.Errorf("abs path %q: %w", dstPath, err)
			}

			// 正文纯文本随文章一起写库，供搜索接口做子串匹配。
			b.addArticle(mf, categoryID, absPath, common.HTMLToPlainText(htmlContent))
			keep[absPath] = true
			converted++
		}

		// 目录里有 md 文件但 meta.yaml 未登记，不会被转换，需要提醒补登记。
		for _, title := range mdTitles {
			if !listed[title] {
				unlisted = append(unlisted, filepath.Join(mc.Category, title+".md"))
			}
		}
	}

	// 4. 清理输出目录中本次未生成的旧 html 与配图（文章改名、删除、换分类或分类被跳过后的残留）。
	removed, err := cleanStale(outDir, keep)
	if err != nil {
		return fmt.Errorf("clean stale files: %w", err)
	}

	// 5. 全量写入数据库（事务内清理旧数据）。
	if err := model.SyncBlogData(b.categories, b.tags, b.articles, b.relations); err != nil {
		return fmt.Errorf("sync db: %w", err)
	}

	// 6. 生成 sitemap.xml（仅在指定了输出路径时）。
	if sitemapPath != "" {
		if err := writeSitemap(sitemapPath, baseURL, b); err != nil {
			return err
		}
		log.Printf("生成 sitemap: %s", sitemapPath)
	}

	// 7. 汇总被跳过的分类、meta 与 md 文件的不一致：这是给人看的报告，用 fmt 输出，不带 log 时间前缀。
	if len(noCover) > 0 {
		fmt.Printf("缺少配图 %s 的分类（%d 个，分类及其文章均未生成）:\n", coverFile, len(noCover))
		for _, name := range noCover {
			fmt.Printf("  - %s\n", name)
		}
	}
	if len(missing) > 0 {
		fmt.Printf("meta.yaml 有登记但找不到 md 文件（%d 篇，已跳过）:\n", len(missing))
		for _, p := range missing {
			fmt.Printf("  - %s\n", p)
		}
	}
	if len(unlisted) > 0 {
		fmt.Printf("md 文件未登记在 meta.yaml（%d 篇，未转换）:\n", len(unlisted))
		for _, p := range unlisted {
			fmt.Printf("  - %s\n", p)
		}
	}

	fmt.Printf("完成: 转换 %d 篇, 缺少 md %d 篇, 未登记 md %d 篇, 清理残留 %d 个; 分类 %d, 缺配图跳过 %d, 标签 %d\n",
		converted, len(missing), len(unlisted), removed, len(b.categories), len(noCover), len(b.tags))
	return nil
}

// copyCover 把分类的配图复制到输出目录的「分类/cover.svg」，返回其绝对路径。
// 配图不存在时返回的错误满足 errors.Is(err, os.ErrNotExist)。
func copyCover(srcDir, outDir, category string) (string, error) {
	data, err := os.ReadFile(filepath.Join(srcDir, category, coverFile))
	if err != nil {
		return "", fmt.Errorf("read cover of %q: %w", category, err)
	}
	dstPath, err := filepath.Abs(filepath.Join(outDir, category, coverFile))
	if err != nil {
		return "", fmt.Errorf("abs cover path of %q: %w", category, err)
	}
	if err := os.MkdirAll(filepath.Dir(dstPath), 0755); err != nil {
		return "", fmt.Errorf("create out dir: %w", err)
	}
	if err := os.WriteFile(dstPath, data, 0644); err != nil {
		return "", fmt.Errorf("write cover of %q: %w", category, err)
	}
	return dstPath, nil
}

// listMarkdownTitles 返回分类目录下所有 md 文件的标题（去后缀并清洗不可见字符），忽略隐藏文件以免误报未登记。
func listMarkdownTitles(dir string) ([]string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("read category dir %q: %w", dir, err)
	}
	var titles []string
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || strings.HasPrefix(name, ".") || !strings.EqualFold(filepath.Ext(name), ".md") {
			continue
		}
		titles = append(titles, common.CleanName(strings.TrimSuffix(name, filepath.Ext(name))))
	}
	return titles, nil
}

// cleanStale 删除输出目录中本次未生成的 html 与分类配图，并移除因此变空的子目录。
// keep 为本次生成的文件的绝对路径集合，其他类型的文件一律保留。返回删除的文件数。
// 隐藏文件与隐藏目录一律跳过、不递归也不删除，并计入「非空」，
// 使含隐藏文件的目录不会被当成空目录删掉。
func cleanStale(outDir string, keep map[string]bool) (int, error) {
	absOut, err := filepath.Abs(outDir)
	if err != nil {
		return 0, err
	}
	if _, err := os.Stat(absOut); os.IsNotExist(err) {
		return 0, nil
	}

	removed := 0
	// walk 返回该目录处理完后是否已空，供上层决定是否删除它。
	var walk func(dir string) (bool, error)
	walk = func(dir string) (bool, error) {
		entries, err := os.ReadDir(dir)
		if err != nil {
			return false, err
		}
		remaining := 0
		for _, entry := range entries {
			path := filepath.Join(dir, entry.Name())
			// 隐藏文件 / 目录不碰，但要计入非空，避免把它们所在的目录删掉。
			if strings.HasPrefix(entry.Name(), ".") {
				remaining++
				continue
			}
			if entry.IsDir() {
				empty, err := walk(path)
				if err != nil {
					return false, err
				}
				if !empty {
					remaining++
					continue
				}
				if err := os.Remove(path); err != nil {
					return false, err
				}
				log.Printf("删除空目录: %s", path)
				continue
			}
			generated := filepath.Ext(entry.Name()) == ".html" || entry.Name() == coverFile
			if !generated || keep[path] {
				remaining++
				continue
			}
			if err := os.Remove(path); err != nil {
				return false, err
			}
			log.Printf("删除残留文件: %s", path)
			removed++
		}
		return remaining == 0, nil
	}

	// 输出目录本身即使为空也保留。
	if _, err := walk(absOut); err != nil {
		return removed, err
	}
	return removed, nil
}

// loadMeta 扫描源目录的一级子目录作为分类（无 meta.yaml 的跳过并打日志），按目录名升序返回以保证结果稳定。
func loadMeta(srcDir string) ([]metaCategory, error) {
	entries, err := os.ReadDir(srcDir)
	if err != nil {
		return nil, fmt.Errorf("read src dir %q: %w", srcDir, err)
	}

	var metas []metaCategory
	for _, entry := range entries {
		// 只看一级子目录，忽略隐藏目录（如 .git）。
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		metaPath := filepath.Join(srcDir, entry.Name(), "meta.yaml")
		files, err := loadCategoryMeta(metaPath)
		if err != nil {
			if os.IsNotExist(err) {
				log.Printf("跳过（缺少 meta.yaml）: %s", metaPath)
				continue
			}
			return nil, err
		}
		metas = append(metas, metaCategory{
			// 清洗名称中的不可见字符（如零宽空格），避免同名分类因此被拆成两个、破坏去重与排序。
			Category: common.CleanName(entry.Name()),
			Files:    files,
		})
	}
	return metas, nil
}

// loadCategoryMeta 解析分类目录下的 meta.yaml（文章元信息数组），文件不存在时返回的错误满足 os.IsNotExist。
func loadCategoryMeta(path string) ([]metaFile, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, err
		}
		return nil, fmt.Errorf("read meta %q: %w", path, err)
	}
	var files []metaFile
	if err := yaml.Unmarshal(data, &files); err != nil {
		return nil, fmt.Errorf("parse meta %q: %w", path, err)
	}
	// 清洗标题和标签中的不可见字符，避免同名标签被拆成两个。
	for i := range files {
		f := &files[i]
		f.Title = common.CleanName(f.Title)
		for j := range f.Tags {
			f.Tags[j] = common.CleanName(f.Tags[j])
		}
	}
	return files, nil
}

// builder 负责把 meta 数据组装成待写库的各表记录，并统一分配 id、去重。
type builder struct {
	categories []model.Category
	tags       []model.Tag
	articles   []model.Article
	relations  []model.ArticleTag

	categoryIDs map[string]int64 // 分类名 -> id
	tagIDs      map[string]int64 // 标签名 -> id
	nextArticle int64
}

func newBuilder() *builder {
	return &builder{
		categoryIDs: make(map[string]int64),
		tagIDs:      make(map[string]int64),
	}
}

// categoryID 返回分类名对应的 id，不存在则新建，coverPath 为其配图的绝对路径。
func (b *builder) categoryID(name, coverPath string) int64 {
	if id, ok := b.categoryIDs[name]; ok {
		return id
	}
	id := int64(len(b.categories) + 1)
	b.categoryIDs[name] = id
	b.categories = append(b.categories, model.Category{ID: id, Name: name, CoverPath: coverPath})
	return id
}

// tagID 返回标签名对应的 id，不存在则新建。
func (b *builder) tagID(name string) int64 {
	if id, ok := b.tagIDs[name]; ok {
		return id
	}
	id := int64(len(b.tags) + 1)
	b.tagIDs[name] = id
	b.tags = append(b.tags, model.Tag{ID: id, Name: name})
	return id
}

// addArticle 记录一篇文章及其标签关联，path 为 html 绝对路径，content 为搜索用的正文纯文本。
func (b *builder) addArticle(mf metaFile, categoryID int64, path, content string) {
	b.nextArticle++
	articleID := b.nextArticle
	b.articles = append(b.articles, model.Article{
		ID:         articleID,
		Title:      mf.Title,
		Date:       mf.Date,
		Path:       path,
		CategoryID: categoryID,
		Content:    content,
	})

	// 同一篇文章内标签去重，避免关联表唯一索引冲突。
	seen := make(map[int64]bool)
	for _, tagName := range mf.Tags {
		tagID := b.tagID(tagName)
		if seen[tagID] {
			continue
		}
		seen[tagID] = true
		b.relations = append(b.relations, model.ArticleTag{
			ArticleID: articleID,
			TagID:     tagID,
		})
	}
}
