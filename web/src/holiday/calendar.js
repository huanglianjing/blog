import solarLunar from 'solarlunar'

// 留空跟随访客本地日期。预览时填公历日期，如 '2027-02-06'，只影响首页装饰。
// 2027 年：元旦 01-01、春节 02-06、元宵 02-20、端午 06-09、七夕 08-08、
// 中秋 09-15、国庆 10-01、程序员节 10-24、万圣节 10-31、圣诞节 12-25。
export const PREVIEW_DATE = ''

export function holidayOn(date) {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const md = month * 100 + day

  if (md <= 103) return { name: '元旦', year }
  if (md === 1024) return { name: '程序员节' }
  if (md === 1031 || md === 1101) return { name: '万圣节' }
  if (md >= 1223 && md <= 1226) return { name: '圣诞节' }

  const { lYear, lMonth, lDay, isLeap } = solarLunar.solar2lunar(year, month, day)
  if (!isLeap) {
    // 腊月底就换成即将到来的生肖，除夕和初一保持一致。
    if (lMonth === 12 && lDay >= 27) return { name: '春节', year: lYear + 1 }
    if (lMonth === 1 && lDay <= 8) return { name: '春节', year: lYear }
    if (lMonth === 1 && lDay === 15) return { name: '元宵节' }
    if (lMonth === 5 && lDay === 5) return { name: '端午节' }
    if (lMonth === 7 && lDay === 7) return { name: '七夕节' }
    if (lMonth === 8 && lDay === 15) return { name: '中秋节' }
  }
  // 中秋只有一天，和国庆假期重合时优先展示中秋。
  if (md >= 1001 && md <= 1007) return { name: '国庆节' }
  return null
}
