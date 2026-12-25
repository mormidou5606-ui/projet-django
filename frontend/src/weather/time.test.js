import test from 'node:test'
import assert from 'node:assert/strict'
import {
  minute,
  difference,
  fresh,
  period,
  calendar,
  gridMatches,
} from './time.js'
const now = Date.UTC(2026, 11, 21, 14, 0, 0),
  ts = now / 1000
test('the hourly model changes at the boundary without promoting a future slot', () => {
  assert.equal(period(ts, now - 1), 'future')
  assert.equal(period(ts, now), 'present')
  assert.equal(period(ts, now + 3600000), 'past')
})
test('archives, delayed grids, clock reversals and missing hours cannot be live', () => {
  const times = [ts - 3600, ts]
  assert.equal(fresh({ at: now - 45 * minute + 1 }, times, now), true)
  for (const data of [
    { at: now, archive: true },
    { at: now - 45 * minute },
    { at: now + 1 },
    null,
  ])
    assert.equal(fresh(data, times, now), false)
  assert.equal(fresh({ at: now }, [ts - 3600], now), false)
  assert.equal(fresh({ at: now }, [ts + 3600], now), false)
})
test('UTC grids shift two historical days at midnight', () => {
  const times = [Date.UTC(2026, 11, 19) / 1000]
  assert.equal(gridMatches(times, now), true)
  assert.equal(gridMatches(times, Date.UTC(2026, 11, 22)), false)
})
test('one UTC instant has distinct civil times, including the repeated DST hour', () => {
  const ny = calendar('en', 'America/New_York'),
    tokyo = calendar('en', 'Asia/Tokyo')
  assert.equal(ny(ts, false), '09:00')
  assert.equal(tokyo(ts, false), '23:00')
  const t = Date.UTC(2026, 10, 1, 5, 30) / 1000
  assert.equal(ny(t, false), ny(t + 3600, false))
  assert.notEqual(ny(t, 'full'), ny(t + 3600, 'full'))
})
test('server clock ignores invalid and slow responses and compensates large skew', () => {
  const date = new Date(now).toUTCString()
  assert.equal(difference(null, now, now), null)
  assert.equal(difference(date, now, now + 5000), null)
  assert.equal(difference(date, now, now + 50), 0)
  assert.equal(difference(date, now + 10000, now + 11000), -10000)
})
