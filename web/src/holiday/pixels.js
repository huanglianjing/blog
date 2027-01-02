// 点阵中每个字符占一格，点号留空。相同颜色的横线合成一条 SVG 路径。
export function pixels(grid) {
  const rows = grid.trim().split(/\s+/)
  const paths = {}
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const color = run[1]
      paths[color] = (paths[color] || '') + `M${run.index} ${y}h${run[0].length}v1H${run.index}z`
    }
  })
  return { width: Math.max(...rows.map(row => row.length)), height: rows.length, paths }
}
