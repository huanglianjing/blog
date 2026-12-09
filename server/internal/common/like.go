package common

import "strings"

// LikeEscapeChar 是 LIKE 模式的转义字符，SQL 需写成 `col LIKE ? ESCAPE '\'`。
const LikeEscapeChar = `\`

// EscapeLike 转义 LIKE 特殊字符使关键词按字面量匹配；反斜杠必须最先替换，否则会重复转义。
func EscapeLike(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, "%", `\%`)
	s = strings.ReplaceAll(s, "_", `\_`)
	return s
}

// LikePattern 把关键词包装成子串匹配的 LIKE 模式 %关键词%。
func LikePattern(keyword string) string {
	return "%" + EscapeLike(keyword) + "%"
}
