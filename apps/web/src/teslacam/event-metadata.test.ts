import { parseEventMetadata, readEventMetadata } from './event-metadata'
import { MAX_EVENT_METADATA_SIZE, MAX_METADATA_STRING_LENGTH, ScanLimitError } from './scan-limits'

describe('parseEventMetadata', () => {
  it('retains every known string field from valid metadata', () => {
    const result = parseEventMetadata({
      timestamp: '2026-08-21_14-30-45',
      city: 'Sample city',
      street: 'Sample street',
      est_lat: '35.0000',
      est_lon: '139.0000',
      reason: 'sentry_aware_object_detection',
      camera: 'left_repeater',
    })

    expect(result).toEqual({
      timestamp: '2026-08-21_14-30-45',
      city: 'Sample city',
      street: 'Sample street',
      est_lat: '35.0000',
      est_lon: '139.0000',
      reason: 'sentry_aware_object_detection',
      camera: 'left_repeater',
    })
  })

  it('omits absent optional fields and ignores unknown metadata fields', () => {
    const result = parseEventMetadata({
      timestamp: '2026-08-21_14-30-45',
      untrusted_extra: 'discarded',
    })

    expect(result).toEqual({ timestamp: '2026-08-21_14-30-45' })
  })

  it.each([
    null,
    [],
    42,
    { timestamp: 42 },
    { timestamp: '2026-08-21_14-30-45', reason: 42 },
  ])('returns null instead of coercing invalid metadata', (value) => {
    expect(parseEventMetadata(value)).toBeNull()
  })

  it.each(['timestamp', 'city', 'street', 'est_lat', 'est_lon', 'reason', 'camera'])(
    'rejects an oversized %s string instead of retaining or truncating it',
    (field) => {
      const metadata = {
        timestamp: '2026-08-21_14-30-45',
        [field]: 'x'.repeat(MAX_METADATA_STRING_LENGTH + 1),
      }

      expect(() => parseEventMetadata(metadata)).toThrow(ScanLimitError)
    },
  )
})

describe('readEventMetadata', () => {
  it('checks a growing file again before reading its contents', async () => {
    const snapshot = new File(['x'.repeat(MAX_EVENT_METADATA_SIZE + 1)], 'event.json')
    const text = vi.fn().mockResolvedValue('{"timestamp":"later"}')
    Object.defineProperty(snapshot, 'text', { value: text })
    const file = {
      name: snapshot.name,
      relativePath: snapshot.name,
      size: 10,
      type: 'application/json',
      getFile: () => Promise.resolve(snapshot),
    }

    await expect(readEventMetadata(file)).rejects.toMatchObject({ kind: 'metadata-size' })
    expect(text).not.toHaveBeenCalled()
  })
})
