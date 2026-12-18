// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'

const mockSync = vi.fn(async () => true)
const mockPushOnly = vi.fn(async () => true)

vi.mock('../db/sync', () => ({
  sync: (...args: unknown[]) => mockSync(...(args as [])),
  pushOnly: (...args: unknown[]) => mockPushOnly(...(args as [])),
  shouldWarnBeforeUnload: (status: string) => status === 'unsynced' || status === 'syncing',
}))

vi.mock('../lib/mixpanel', () => ({
  track: vi.fn(),
  AnalyticsEvents: {
    SYNC_TRIGGERED: 'sync_triggered',
    SYNC_COMPLETED: 'sync_completed',
    SYNC_FAILED: 'sync_failed',
  },
}))

import { useSync } from '../hooks/useSync'

/** Note id passed to pushOnly(userId, signal, noteId, token) */
function pushedNoteIds(): (string | undefined)[] {
  return mockPushOnly.mock.calls.map(call => (call as unknown[])[2] as string | undefined)
}

async function renderSync() {
  const rendered = renderHook(() => useSync({ userId: 'user-1', enabled: true, accessToken: 'token' }))
  // Let the mount sync settle so it doesn't interfere with the assertions
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  mockPushOnly.mockClear()
  return rendered
}

beforeEach(() => {
  vi.useFakeTimers()
  mockSync.mockClear()
  mockPushOnly.mockClear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useSync debounce', () => {
  it('a pending push survives an edit to a different note', async () => {
    const { result } = await renderSync()

    act(() => { result.current.debouncedSync('note-a') })
    // Second note edited before the first note's 1s debounce elapses
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    act(() => { result.current.debouncedSync('note-b') })

    // At t=1000 note-a's timer fires. With a single shared timer, note-b's
    // call would have cancelled it and note-a would never reach the server.
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })

    expect(pushedNoteIds()).toContain('note-a')
  })

  it('coalesces rapid edits to the same note into one push', async () => {
    const { result } = await renderSync()

    act(() => { result.current.debouncedSync('note-a') })
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    act(() => { result.current.debouncedSync('note-a') })
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    act(() => { result.current.debouncedSync('note-a') })

    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })

    expect(pushedNoteIds().filter(id => id === 'note-a')).toHaveLength(1)
  })

  it('replays a push requested while a sync is in flight', async () => {
    let releaseSync: (() => void) | null = null
    mockPushOnly.mockImplementationOnce(async () => {
      await new Promise<void>(resolve => { releaseSync = resolve })
      return true
    })

    const { result } = await renderSync()

    act(() => { result.current.debouncedSync('note-a') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(pushedNoteIds()).toEqual(['note-a'])

    // Edit lands while note-a's push is still running
    act(() => { result.current.debouncedSync('note-b') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })

    await act(async () => {
      releaseSync?.()
      await vi.advanceTimersByTimeAsync(0)
    })

    // The deferred request is replayed as a flush of every dirty note
    // (noteId undefined) rather than being dropped.
    expect(mockPushOnly.mock.calls.length).toBeGreaterThan(1)
  })
})
