import { describe, expect, it } from 'vitest'

import type { TeslaCamEvent } from '../teslacam/types'
import { eventMatchesFilters, type EventFilters } from './event-filters'

const event: TeslaCamEvent = {
  id: 'sentry-1',
  category: 'sentry',
  timestamp: '2026-12-23_12-34-56',
  segments: [],
}

function matches(query: string): boolean {
  const filters: EventFilters = { category: 'all', dateKey: null, query }
  return eventMatchesFilters(event, filters)
}

describe('eventMatchesFilters query', () => {
  it('matches the displayed date, clock, category id and label', () => {
    expect(matches('2026-12-23')).toBe(true)
    expect(matches('12:34')).toBe(true)
    expect(matches('SENTRY')).toBe(true)
    expect(matches('セントリー')).toBe(true)
    expect(matches('saved')).toBe(false)
  })

  it('matches full-width digits and separators typed through a Japanese IME', () => {
    expect(matches('２０２６－１２－２３')).toBe(true)
    expect(matches('１２：３４')).toBe(true)
    expect(matches('２０２６－１２－２３\u3000１２：３４')).toBe(true)
  })

  it('matches half-width katakana and full-width latin category names', () => {
    expect(matches('ｾﾝﾄﾘｰ')).toBe(true)
    expect(matches('ＳＥＮＴＲＹ')).toBe(true)
  })

  it('still rejects non-matching full-width input', () => {
    expect(matches('２０２５')).toBe(false)
  })
})
