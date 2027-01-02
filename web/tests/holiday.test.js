import test from 'node:test'
import assert from 'node:assert/strict'
import { holidayOn } from '../src/holiday/calendar.js'
import { sceneFor } from '../src/holiday/scenes.js'

test('2027 全年只在指定日期展示对应装饰，含起止日', () => {
  const actual = {}
  for (let date = new Date(2027, 0, 1); date.getFullYear() === 2027; date.setDate(date.getDate() + 1)) {
    const holiday = holidayOn(date)
    if (!holiday) continue
    assert.ok(sceneFor(holiday))
    const days = actual[holiday.name] ??= []
    days.push((date.getMonth() + 1) * 100 + date.getDate())
  }

  assert.deepEqual(actual, {
    元旦: [101, 102, 103],
    春节: [203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213],
    元宵节: [220],
    端午节: [609],
    七夕节: [808],
    中秋节: [915],
    国庆节: [1001, 1002, 1003, 1004, 1005, 1006, 1007],
    程序员节: [1024],
    万圣节: [1031, 1101],
    圣诞节: [1223, 1224, 1225, 1226],
  })
})

test('春节跨农历年，腊月有三十时也从廿七开始，生肖与新年一致', () => {
  assert.equal(holidayOn(new Date(2024, 1, 5)), null)
  for (const day of [6, 9, 10, 17]) {
    assert.deepEqual(holidayOn(new Date(2024, 1, day)), { name: '春节', year: 2024 })
  }
  assert.equal(holidayOn(new Date(2024, 1, 18)), null)
})

test('闰五月不重复过端午，中秋与国庆重合时只替换一天', () => {
  assert.equal(holidayOn(new Date(2028, 4, 28)).name, '端午节')
  assert.equal(holidayOn(new Date(2028, 5, 27)), null)
  assert.equal(holidayOn(new Date(2028, 9, 2)).name, '国庆节')
  assert.equal(holidayOn(new Date(2028, 9, 3)).name, '中秋节')
  assert.equal(holidayOn(new Date(2028, 9, 4)).name, '国庆节')
})
