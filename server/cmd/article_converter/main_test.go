package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/huanglianjing/blog/server/internal/model"
)

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// 有配图的分类正常生成并带出配图；配图被删掉后再次运行，该分类及其文章、旧产物都应消失。
func TestRunRequiresCover(t *testing.T) {
	root := t.TempDir()
	src, out, db := filepath.Join(root, "src"), filepath.Join(root, "out"), filepath.Join(root, "blog.db")
	for _, c := range []string{"甲", "乙"} {
		writeFile(t, filepath.Join(src, c, "meta.yaml"), "- title: 文章"+c+"\n  date: 2026-01-01 00:00:00\n  tags: [标签"+c+"]\n")
		writeFile(t, filepath.Join(src, c, "文章"+c+".md"), "正文")
		writeFile(t, filepath.Join(src, c, coverFile), "<svg>"+c+"</svg>")
	}

	check := func(wantB bool) {
		t.Helper()
		if err := run(src, out, db, "", ""); err != nil {
			t.Fatal(err)
		}
		for c, want := range map[string]bool{"甲": true, "乙": wantB} {
			category, err := model.GetCategoryByName(c)
			if err != nil {
				t.Fatal(err)
			}
			if (category != nil) != want {
				t.Errorf("分类 %s 入库 = %v, 期望 %v", c, category != nil, want)
			}
			cover := filepath.Join(out, c, coverFile)
			if category != nil && category.CoverPath != cover {
				t.Errorf("分类 %s 配图路径 = %q, 期望 %q", c, category.CoverPath, cover)
			}
			for _, p := range []string{cover, filepath.Join(out, c, "文章"+c+".html")} {
				if exists(p) != want {
					t.Errorf("%s 存在 = %v, 期望 %v", p, exists(p), want)
				}
			}
		}
		wantArticles := int64(1)
		if wantB {
			wantArticles = 2
		}
		if n, err := model.CountArticles(); err != nil || n != wantArticles {
			t.Errorf("文章数 = %d (err %v), 期望 %d", n, err, wantArticles)
		}
	}

	check(true)
	if err := os.Remove(filepath.Join(src, "乙", coverFile)); err != nil {
		t.Fatal(err)
	}
	check(false)
}
