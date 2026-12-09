package common

import (
	"sort"
	"strings"
	"unicode"

	"github.com/mozillazg/go-pinyin"
)

// 名称排序的分组序号：数字 < 字母 < 汉字 < 其它。
const (
	sortRankDigit   = 0
	sortRankLetter  = 1
	sortRankChinese = 2
	sortRankOther   = 3
)

var pinyinArg = pinyin.NewArgs()

// NameSortKey 生成名称排序键（数字 -> 字母 -> 汉字 -> 其它，字母不分大小写，汉字按拼音），可直接按字典序比较。
func NameSortKey(name string) string {
	var b strings.Builder
	for _, r := range name {
		var rank int
		var norm string
		switch {
		case unicode.IsDigit(r):
			rank = sortRankDigit
			norm = string(r)
		case r <= unicode.MaxASCII && unicode.IsLetter(r):
			rank = sortRankLetter
			norm = string(unicode.ToLower(r))
		case unicode.Is(unicode.Han, r):
			rank = sortRankChinese
			if py := pinyin.SinglePinyin(r, pinyinArg); len(py) > 0 {
				norm = py[0]
			} else {
				norm = string(r)
			}
		default:
			rank = sortRankOther
			norm = string(unicode.ToLower(r))
		}
		// 每个字符写成 "<rank><norm>\x00"：rank 保证分组优先，\x00 作字符边界避免前缀相同时错乱。
		b.WriteByte(byte('0' + rank))
		b.WriteString(norm)
		b.WriteByte(0)
	}
	return b.String()
}

// SortNames 按 NameSortKey 规则就地排序名称列表。
func SortNames(names []string) {
	keys := make(map[string]string, len(names))
	for _, n := range names {
		keys[n] = NameSortKey(n)
	}
	sort.SliceStable(names, func(i, j int) bool {
		return keys[names[i]] < keys[names[j]]
	})
}
