package common

import "strings"

// 需要剔除的不可见字符（零宽字符 / BOM），用码点转义以免源码里嵌入不可见字符。
const (
	runeZWSP = '\u200b' // 零宽空格 ZERO WIDTH SPACE
	runeZWNJ = '\u200c' // 零宽非连接符 ZERO WIDTH NON-JOINER
	runeZWJ  = '\u200d' // 零宽连接符 ZERO WIDTH JOINER
	runeBOM  = '\ufeff' // 字节序标记 / 零宽不换行空格
)

// CleanName 去除零宽字符与首尾空白，避免本应相同的分类名、标题、标签名被当成两个。
func CleanName(s string) string {
	cleaned := strings.Map(func(r rune) rune {
		switch r {
		case runeZWSP, runeZWNJ, runeZWJ, runeBOM:
			return -1 // 丢弃
		}
		return r
	}, s)
	return strings.TrimSpace(cleaned)
}
