package common

import (
	"encoding/xml"
	"fmt"
	"strings"
)

// sitemapXMLNS 是 sitemap 协议 0.9 的命名空间。
const sitemapXMLNS = "http://www.sitemaps.org/schemas/sitemap/0.9"

// SitemapEntry 是 sitemap 中的一条 URL。
type SitemapEntry struct {
	// Segments 是路径各段的原始文本（如 {"article", "GORM：Go ORM框架"}），空切片表示首页，生成时逐段编码。
	Segments []string

	// LastMod 是最后修改日期（YYYY-MM-DD），为空则该条不输出 lastmod。
	LastMod string
}

// sitemapURLSet 对应 sitemap.xml 的根元素 urlset。
type sitemapURLSet struct {
	XMLName xml.Name         `xml:"urlset"`
	Xmlns   string           `xml:"xmlns,attr"`
	URLs    []sitemapURLNode `xml:"url"`
}

// sitemapURLNode 对应 sitemap.xml 中的一个 url 元素。
type sitemapURLNode struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod,omitempty"`
}

// BuildSitemap 按 sitemap 协议 0.9 生成完整内容，URL 由 baseURL（去掉末尾斜杠）与编码后的路径拼成。
func BuildSitemap(baseURL string, entries []SitemapEntry) ([]byte, error) {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if base == "" {
		return nil, fmt.Errorf("站点根地址为空")
	}

	urls := make([]sitemapURLNode, 0, len(entries))
	for _, e := range entries {
		loc := base
		for _, seg := range e.Segments {
			loc += "/" + EncodeURIComponent(seg)
		}
		urls = append(urls, sitemapURLNode{Loc: loc, LastMod: e.LastMod})
	}

	body, err := xml.MarshalIndent(sitemapURLSet{Xmlns: sitemapXMLNS, URLs: urls}, "", "  ")
	if err != nil {
		return nil, fmt.Errorf("marshal sitemap: %w", err)
	}

	var b strings.Builder
	b.WriteString(xml.Header) // 自带结尾换行
	b.Write(body)
	b.WriteByte('\n')
	return []byte(b.String()), nil
}

// EncodeURIComponent 与浏览器 encodeURIComponent 一致地百分号编码；不能换成 url.PathEscape，它保留 $&+,:;=@，会与前端路径不一致。
func EncodeURIComponent(s string) string {
	const upperhex = "0123456789ABCDEF"
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		c := s[i]
		if isURIComponentUnreserved(c) {
			b.WriteByte(c)
			continue
		}
		b.WriteByte('%')
		b.WriteByte(upperhex[c>>4])
		b.WriteByte(upperhex[c&0x0f])
	}
	return b.String()
}

// isURIComponentUnreserved 判断字节是否属于 encodeURIComponent 不编码的字符。
func isURIComponentUnreserved(c byte) bool {
	switch {
	case c >= 'A' && c <= 'Z', c >= 'a' && c <= 'z', c >= '0' && c <= '9':
		return true
	}
	switch c {
	case '-', '_', '.', '!', '~', '*', '\'', '(', ')':
		return true
	}
	return false
}
