import * as art from './sprites.js'
import { zodiac } from './zodiac.js'

// 中央图以顶栏空隙的中心为原点，两侧小图案按 sides 的顺序循环。
const place = (art, x, y = 0, flip = false) => ({ art, x, y, flip })
const gold = art.spark('G')
const frost = art.spark('a')
const lilac = art.spark('P')

export function sceneFor({ name, year }) {
  switch (name) {
    case '元旦':
      return {
        width: 63,
        pieces: [
          place(art.burst, -24, -2), place(art.burst, 24, 1),
          place(art.number(year, 'N'), 0, 1), place(art.number(year, 'B'), 0),
          place(art.star, 0, -8), place(gold, -11, 8), place(gold, 11, 8),
        ],
        sides: [art.ribbon, gold, art.spark('b'), art.star, art.burst, frost],
      }
    case '春节':
      return {
        width: 59,
        pieces: [
          place(art.lantern, -24, -2), place(art.lantern, 24, -2),
          place(art.scroll, -14), place(art.scroll, 14),
          place(zodiac(year), 0, -4), place(art.envelope, 0, 7),
        ],
        sides: [gold, art.crackers, art.spark('s'), art.envelope, art.star],
      }
    case '元宵节':
      return {
        width: 51,
        pieces: [place(art.skyLantern, -20, -4), place(art.bowl, 0, 2), place(art.skyLantern, 20, -4)],
        sides: [gold, art.spark('s'), art.skyLantern, art.star, art.spark('g')],
      }
    case '端午节':
      return {
        width: 49,
        pieces: [
          place(art.dragon, -17, -4), place(art.zongzi, -3, -2), place(art.zongzi, 11, -2),
          place(art.hull, 1, 6),
        ],
        sides: [art.leaf, art.wave, art.spark('L'), art.zongzi, art.wave, art.spark('C')],
      }
    case '七夕节':
      return {
        width: 47,
        pieces: [
          place(art.bridge, 0, 7), place(art.magpie, -8, -1), place(art.magpie, 8, -1, true),
          place(art.heart, 0, -8),
        ],
        sides: [lilac, art.comet, art.spark('b'), art.star, art.spark('p'), art.heart],
      }
    case '中秋节':
      return {
        width: 51,
        pieces: [
          place(art.moon, 0, -1), place(art.cloud, 17, -4),
          place(art.rabbit, -15, 3), place(art.cloud, -2, 8), place(art.cake, 15, 5),
        ],
        sides: [art.blossom, gold, frost, art.cloud, art.star, art.spark('g')],
      }
    case '国庆节':
      return {
        width: 71,
        pieces: [place(art.flag, -29, -2), place(art.flag, 29, -2), place(art.gate, 0)],
        sides: [art.salute, art.star, gold, art.spark('s'), art.salute, art.spark('g')],
      }
    case '程序员节':
      return {
        width: 55,
        pieces: [
          place(art.terminal, -16), place(art.number(1024, 'T'), 10, 1),
          place(art.number(1024, 't'), 10), place(art.cursor, 26, 4),
        ],
        sides: [art.binary, art.one, art.zero, art.binary, art.zero, art.one],
      }
    case '万圣节':
      return {
        width: 57,
        pieces: [
          place(art.web, -22, -5), place(art.ghost, -16, 2), place(art.pumpkin, 1, 1),
          place(art.bat, 20, -6), place(art.bat, 20, 6),
        ],
        sides: [lilac, art.spark('O'), art.bat, art.spark('p'), art.ghost, gold],
      }
    case '圣诞节':
      // 雪橇沿用原来的 SVG，圣诞树、雪花和星星在两侧。
      return { width: 45, pieces: [], sides: [art.tree, art.star, art.snow, gold, art.gift, frost] }
  }
}
