import { createTaskPool, mapWithConcurrency } from './task-pool'

function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('createTaskPool', () => {
  it('never runs more tasks than its limit at once', async () => {
    const pool = createTaskPool(2)
    const gates = Array.from({ length: 5 }, deferred)
    let running = 0
    let peak = 0
    const results = gates.map((gate, index) => pool.run(async () => {
      running += 1
      peak = Math.max(peak, running)
      await gate.promise
      running -= 1
      return index
    }))

    await Promise.resolve()
    expect(running).toBe(2)
    for (const gate of gates) gate.resolve()

    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2, 3, 4])
    expect(peak).toBe(2)
  })

  it('rejects every queued read and all later reads even when a running read fails', async () => {
    const pool = createTaskPool(1)
    const gate = deferred()
    const failure = new Error('file removed')
    const running = pool.run(async () => {
      await gate.promise
      throw failure
    })
    const read = vi.fn(async () => 'unexpected')
    const pending = [pool.run(read), pool.run(read)]

    pool.cancel()
    await Promise.all(pending.map((task) => expect(task).rejects.toThrow('cancelled')))
    pool.cancel()
    await expect(pool.run(read)).rejects.toThrow('cancelled')
    gate.resolve()
    await expect(running).rejects.toBe(failure)
    await expect(pool.run(read)).rejects.toThrow('cancelled')
    expect(read).not.toHaveBeenCalled()
  })

  it('stops starting queued tasks once cancelled', async () => {
    const pool = createTaskPool(1)
    const gate = deferred()
    const started: number[] = []
    const first = pool.run(async () => {
      started.push(1)
      await gate.promise
    })
    const second = pool.run(async () => {
      started.push(2)
    })

    pool.cancel()
    gate.resolve()

    await first
    await expect(second).rejects.toThrow('cancelled')
    expect(started).toEqual([1])
  })

  it('releases the slot and runs queued tasks when a task throws synchronously', async () => {
    const pool = createTaskPool(1)
    const syncFailure = new Error('sync boom')
    const first = pool.run(() => {
      throw syncFailure
    })
    const second = pool.run(async () => 'recovered')

    await expect(first).rejects.toBe(syncFailure)
    await expect(second).resolves.toBe('recovered')
  })

  it('drains the queue after consecutive synchronous failures behind an active read', async () => {
    const pool = createTaskPool(1)
    const gate = deferred()
    const active = pool.run(() => gate.promise)
    const failure = new Error('snapshot unavailable')
    const broken = vi.fn((): Promise<void> => { throw failure })
    const last = vi.fn(() => Promise.resolve('ready'))
    const results = Promise.allSettled([active, pool.run(broken), pool.run(broken), pool.run(last)])

    expect(broken).not.toHaveBeenCalled()
    expect(last).not.toHaveBeenCalled()
    gate.resolve()
    expect(await results).toEqual([
      { status: 'fulfilled', value: undefined },
      { status: 'rejected', reason: failure },
      { status: 'rejected', reason: failure },
      { status: 'fulfilled', value: 'ready' },
    ])
    expect(broken).toHaveBeenCalledTimes(2)
    expect(last).toHaveBeenCalledTimes(1)
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid concurrency limit %s',
    (invalidLimit) => {
      expect(() => createTaskPool(invalidLimit)).toThrow(RangeError)
    },
  )
})

describe('mapWithConcurrency', () => {
  it('keeps input order and reports each outcome in order', async () => {
    const outcomes = await mapWithConcurrency([30, 10, 20], 2, async (delay) => {
      await new Promise((resolve) => setTimeout(resolve, delay))
      if (delay === 10) throw new Error('ten')
      return delay * 2
    })

    expect(outcomes).toEqual([
      { status: 'fulfilled', value: 60 },
      { status: 'rejected', reason: new Error('ten') },
      { status: 'fulfilled', value: 40 },
    ])
  })
})
