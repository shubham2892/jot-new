import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { db } from '../db/dexie'

// ---------------------------------------------------------------------------
// Supabase mock with chainable builder that records all query operations
// ---------------------------------------------------------------------------
interface MockResult {
  data: unknown
  error: { message: string; code: string; details: string; hint: string } | null
}

interface MockCall {
  table?: string
  method: string
  args: unknown[]
}

let mockCalls: MockCall[] = []
let mockSelectResult: MockResult = { data: [], error: null }
let mockRpcResult: MockResult = { data: '[]', error: null }
let mockRpcHandler: ((args: Record<string, unknown>) => MockResult) | null = null

let mockDeleteResult: MockResult = { data: [], error: null }
let mockStorageRemoveCalls: string[][] = []

function createQueryBuilder(table: string) {
  const builder: Record<string, unknown> = {}
  let hasDelete = false
  const methods = ['select', 'eq', 'gt', 'upsert', 'delete', 'abortSignal']
  for (const m of methods) {
    builder[m] = (...args: unknown[]) => {
      mockCalls.push({ table, method: m, args })
      if (m === 'delete') hasDelete = true
      return builder
    }
  }
  // The terminal await resolves via .then — use delete result when a delete was in the chain
  builder.then = (resolve: (v: unknown) => void) => {
    resolve(hasDelete ? mockDeleteResult : mockSelectResult)
  }
  return builder
}

const MOCK_TOKEN = 'test-access-token'

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: vi.fn((table: string) => createQueryBuilder(table)),
    rpc: vi.fn((_fn: string, args: Record<string, unknown>) => {
      const result = mockRpcHandler ? mockRpcHandler(args) : mockRpcResult
      return {
        abortSignal: () => ({
          then: (resolve: (v: unknown) => void) => resolve(result),
        }),
        then: (resolve: (v: unknown) => void) => resolve(result),
      }
    }),
    storage: {
      from: vi.fn(() => ({
        remove: vi.fn((paths: string[]) => {
          mockStorageRemoveCalls.push(paths)
          return Promise.resolve({ data: [], error: null })
        }),
      })),
    },
  },
  isSupabaseConfigured: true,
  supabaseRestUrl: 'http://localhost:54321/rest/v1',
  supabaseApiKey: 'test-api-key',
}))

// Mock global fetch for pullRemoteNotes (which now uses direct fetch)
const originalFetch = globalThis.fetch
let mockFetchResult: MockResult = { data: [], error: null }

function setupFetchMock() {
  globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    // Respect abort signals like real fetch does
    if (init?.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError')
    }
    const urlStr = typeof url === 'string' ? url : url.toString()
    // Pull requests go to the REST API /notes endpoint
    if (urlStr.includes('/notes')) {
      if (mockFetchResult.error) {
        return new Response(JSON.stringify(mockFetchResult.error), { status: 400 })
      }
      return new Response(JSON.stringify(mockFetchResult.data ?? []), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    // RPC calls for push (both push paths use direct fetch)
    if (urlStr.includes('/rpc/upsert_notes')) {
      const body = init?.body ? JSON.parse(init.body as string) : {}
      const result = mockRpcHandler ? mockRpcHandler(body) : mockRpcResult
      if (result.error) {
        return new Response(JSON.stringify(result.error), { status: 400 })
      }
      return new Response(JSON.stringify(result.data ?? '[]'), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return originalFetch(url as string)
  }) as typeof globalThis.fetch
}

// Need to import after mock is set up
import { sync, pushOnly } from '../db/sync'
import { createNote, updateNote, deleteNote, togglePinNote } from '../hooks/useNotes'

beforeEach(async () => {
  await db.notes.clear()
  mockCalls = []
  mockSelectResult = { data: [], error: null }
  mockRpcResult = { data: '[]', error: null }
  mockRpcHandler = null
  mockDeleteResult = { data: [], error: null }
  mockStorageRemoveCalls = []
  mockFetchResult = { data: [], error: null }
  localStorage.clear()
  setupFetchMock()
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

// ===== 6a: Push race condition tests =====

describe('Push race condition (P0)', () => {
  it('unedited note is marked synced after push', async () => {
    await db.notes.add({
      id: 'push-1',
      content: '<p>Hello</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    mockRpcResult = { data: '[]', error: null }

    const result = await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)
    expect(result).toBe(true)

    const note = await db.notes.get('push-1')
    expect(note!.synced_at).not.toBeNull()
    expect(note!.user_id).toBe('user-1')
  })

  it('concurrent edit during push is not overwritten', async () => {
    const originalUpdatedAt = '2025-01-01T00:00:00Z'
    await db.notes.add({
      id: 'push-race-1',
      content: '<p>Original</p>',
      created_at: originalUpdatedAt,
      updated_at: originalUpdatedAt,
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Intercept the RPC call to simulate a concurrent edit
    mockRpcHandler = () => {
      // Simulate: user edits the note while push is in flight
      // We do this synchronously, but the modify guard checks updated_at
      // Note: updateNote no longer nulls synced_at — dirty detection uses updated_at > synced_at
      db.notes.update('push-race-1', {
        content: '<p>Edited during push</p>',
        updated_at: '2025-06-01T00:00:00Z',
        version: 2,
      })
      return { data: '[]', error: null }
    }

    const result = await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)
    expect(result).toBe(true)

    const note = await db.notes.get('push-race-1')
    // The concurrent edit should be preserved
    expect(note!.content).toBe('<p>Edited during push</p>')
    // synced_at is set to the snapshot's updated_at (the version that was pushed).
    // The note is still dirty because updated_at ('2025-06-01') > synced_at ('2025-01-01').
    expect(note!.synced_at).toBe(originalUpdatedAt)
    expect(note!.version).toBe(2)
  })

  it('note edited during push stays dirty for next cycle', async () => {
    await db.notes.add({
      id: 'push-race-2',
      content: '<p>Original</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // First push: simulate concurrent edit
    mockRpcHandler = () => {
      db.notes.update('push-race-2', {
        content: '<p>V2</p>',
        updated_at: '2025-06-01T00:00:00Z',
        version: 2,
      })
      return { data: '[]', error: null }
    }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)
    const afterFirst = await db.notes.get('push-race-2')
    // synced_at is set to the snapshot's updated_at ('2025-01-01'), not null.
    // The note is still dirty because updated_at ('2025-06-01') > synced_at ('2025-01-01').
    expect(afterFirst!.synced_at).toBe('2025-01-01T00:00:00Z')

    // Second push: no concurrent edit this time
    mockRpcHandler = null
    mockRpcResult = { data: '[]', error: null }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)
    const afterSecond = await db.notes.get('push-race-2')
    expect(afterSecond!.synced_at).not.toBeNull()
    expect(afterSecond!.content).toBe('<p>V2</p>')
  })
})

// ===== 6b: AbortController tests =====

describe('AbortController (P0)', () => {
  it('sync succeeds when signal is not triggered', async () => {
    mockFetchResult = { data: [], error: null }

    const controller = new AbortController()
    const result = await sync('user-1', controller.signal, MOCK_TOKEN)
    expect(result).toBe(true)
  })

  it('sync accepts an already-aborted signal gracefully', async () => {
    // When signal is pre-aborted, fetch will throw AbortError
    // but sync() catches all errors and returns false
    const result = await sync('user-1', AbortSignal.abort(), MOCK_TOKEN)
    expect(result).toBe(false)
  })

  it('signal is forwarded to fetch for pull', async () => {
    mockFetchResult = { data: [], error: null }

    const controller = new AbortController()
    await sync('user-1', controller.signal, MOCK_TOKEN)

    // Verify fetch was called and received a signal (from the internal AbortController
    // that forwards the caller's signal)
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>
    expect(fetchMock).toHaveBeenCalled()
    const fetchOptions = fetchMock.mock.calls[0][1] as RequestInit
    expect(fetchOptions.signal).toBeDefined()
  })
})

// ===== 6c: Incremental sync tests =====

describe('Incremental sync (P1)', () => {
  it('first sync does full pull (no lastPulledAt)', async () => {
    mockFetchResult = { data: [], error: null }

    await sync('user-1', undefined, MOCK_TOKEN)

    const fetchUrl = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0] as string
    expect(fetchUrl).not.toContain('server_updated_at')
  })

  it('subsequent sync uses lastPulledAt for incremental pull', async () => {
    const lastPulled = '2025-06-01T00:00:00Z'
    localStorage.setItem('sync_last_pulled_at_user-1', lastPulled)

    mockFetchResult = { data: [], error: null }

    await sync('user-1', undefined, MOCK_TOKEN)

    const fetchUrl = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0] as string
    expect(fetchUrl).toContain(`server_updated_at=gt.${encodeURIComponent(lastPulled)}`)
  })

  it('lastPulledAt is updated after successful sync', async () => {
    mockFetchResult = { data: [], error: null }

    expect(localStorage.getItem('sync_last_pulled_at_user-1')).toBeNull()

    await sync('user-1', undefined, MOCK_TOKEN)

    const stored = localStorage.getItem('sync_last_pulled_at_user-1')
    expect(stored).not.toBeNull()
    // Should be a recent ISO string
    const diff = Date.now() - new Date(stored!).getTime()
    expect(diff).toBeLessThan(5000)
  })

  it('lastPulledAt is NOT updated after failed sync', async () => {
    localStorage.setItem('sync_last_pulled_at_user-1', '2025-01-01T00:00:00Z')

    mockFetchResult = { data: null, error: { message: 'DB error', code: '500', details: '', hint: '' } }

    const result = await sync('user-1', undefined, MOCK_TOKEN)
    expect(result).toBe(false)

    expect(localStorage.getItem('sync_last_pulled_at_user-1')).toBe('2025-01-01T00:00:00Z')
  })

  it('server_updated_at is used for conflict resolution on pull', async () => {
    // Local note is clean: updated_at == synced_at, nothing pending
    await db.notes.add({
      id: 'inc-conflict-1',
      content: '<p>Local version</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-02-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: '2025-02-01T00:00:00Z',
      user_id: 'user-1',
      version: 2,
    })

    // Remote has server_updated_at > local.synced_at (should win)
    // but updated_at < local.updated_at (clock skew -- would lose under old logic)
    mockFetchResult = {
      data: [{
        id: 'inc-conflict-1',
        content: '<p>Remote version</p>',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-15T00:00:00Z', // older client clock
        server_updated_at: '2025-02-15T00:00:00Z', // newer than synced_at
        is_deleted: false,
        is_pinned: false,
        user_id: 'user-1',
        version: 3,
      }],
      error: null,
    }
    mockRpcResult = { data: '[]', error: null }

    await sync('user-1', undefined, MOCK_TOKEN)

    const note = await db.notes.get('inc-conflict-1')
    // Remote should win because the local note had nothing pending
    expect(note!.content).toBe('<p>Remote version</p>')
  })

  it('pull never overwrites a note with unpushed local edits', async () => {
    // updated_at > synced_at, so the note has edits the server hasn't taken.
    // This is the state after every push, because synced_at holds the client's
    // updated_at while server_updated_at is stamped later by the server.
    await db.notes.add({
      id: 'dirty-guard-1',
      content: '<p>Typed after the last push</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-03-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: '2025-02-01T00:00:00Z',
      user_id: 'user-1',
      version: 2,
    })

    mockFetchResult = {
      data: [{
        id: 'dirty-guard-1',
        content: '<p>Stale server copy</p>',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-02-01T00:00:00Z',
        server_updated_at: '2025-02-15T00:00:00Z', // newer than synced_at
        is_deleted: false,
        is_pinned: false,
        user_id: 'user-1',
        version: 3,
      }],
      error: null,
    }
    let pushedNotes: Record<string, unknown>[] = []
    mockRpcHandler = (args) => {
      pushedNotes = (args.notes ?? []) as Record<string, unknown>[]
      return { data: '[]', error: null }
    }

    await sync('user-1', undefined, MOCK_TOKEN)

    const note = await db.notes.get('dirty-guard-1')
    expect(note!.content).toBe('<p>Typed after the last push</p>')
    // The same sync then flushes it, so the local copy is what reaches the server
    expect(pushedNotes).toHaveLength(1)
    expect(pushedNotes[0].content).toBe('<p>Typed after the last push</p>')
    expect(note!.synced_at).toBe(note!.updated_at)
  })
})

// ===== 6e: Conflict detection tests =====

describe('Conflict detection - version increment (P1)', () => {
  it('createNote starts at version 1', async () => {
    const note = await createNote()
    expect(note.version).toBe(1)
  })

  it('updateNote does NOT increment version (version bumps on push)', async () => {
    const note = await createNote()
    const updated = await updateNote(note.id, '<p>Updated</p>')
    expect(updated!.version).toBe(1) // stays at 1 until pushed
  })

  it('deleteNote does NOT increment version (version bumps on push)', async () => {
    const note = await createNote()
    await deleteNote(note.id)
    const deleted = await db.notes.get(note.id)
    expect(deleted!.version).toBe(1) // stays at 1 until pushed
    expect(deleted!.is_deleted).toBe(true)
  })

  it('togglePinNote does NOT increment version (version bumps on push)', async () => {
    const note = await createNote()
    const pinned = await togglePinNote(note.id)
    expect(pinned!.version).toBe(1) // stays at 1 until pushed
    expect(pinned!.is_pinned).toBe(true)
  })

  it('multiple edits do NOT increment version (version bumps on push)', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>V2</p>')
    await updateNote(note.id, '<p>V3</p>')
    await updateNote(note.id, '<p>V4</p>')
    const final = await db.notes.get(note.id)
    expect(final!.version).toBe(1) // stays at 1 until pushed
  })

  it('version increments on push, not on edit', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>Edited</p>')
    expect((await db.notes.get(note.id))!.version).toBe(1)

    // After push, version should be bumped
    mockRpcResult = { data: '[]', error: null }
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    const pushed = await db.notes.get(note.id)
    expect(pushed!.version).toBe(2) // bumped during push
  })
})

describe('Conflict detection - push behavior (P1)', () => {
  it('push with no conflicts marks notes as synced', async () => {
    await db.notes.add({
      id: 'conf-1',
      content: '<p>Hello</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 2,
    })

    mockRpcResult = { data: '[]', error: null }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    const note = await db.notes.get('conf-1')
    expect(note!.synced_at).not.toBeNull()
  })

  it('push with stale version returns conflict, note stays dirty', async () => {
    await db.notes.add({
      id: 'conf-2',
      content: '<p>My edit</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 2,
    })

    // RPC returns a conflict for this note
    mockRpcResult = {
      data: [{ id: 'conf-2', version: 3, server_updated_at: '2025-02-01T00:00:00Z' }],
      error: null,
    }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    const note = await db.notes.get('conf-2')
    // synced_at should stay null because the note conflicted
    expect(note!.synced_at).toBeNull()
  })

  it('conflicted note is resolved on next pull', async () => {
    await db.notes.add({
      id: 'conf-3',
      content: '<p>Old local</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: '2025-01-01T00:00:00Z',
      user_id: 'user-1',
      version: 2,
    })

    // Pull returns server version with higher server_updated_at
    mockFetchResult = {
      data: [{
        id: 'conf-3',
        content: '<p>Server version wins</p>',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-02-01T00:00:00Z',
        server_updated_at: '2025-02-01T00:00:00Z',
        is_deleted: false,
        is_pinned: false,
        user_id: 'user-1',
        version: 5,
      }],
      error: null,
    }

    await sync('user-1', undefined, MOCK_TOKEN)

    const note = await db.notes.get('conf-3')
    expect(note!.content).toBe('<p>Server version wins</p>')
    expect(note!.version).toBe(5)
  })

  it('new note is always inserted regardless of version', async () => {
    await db.notes.add({
      id: 'conf-new-1',
      content: '<p>Brand new</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    mockRpcResult = { data: '[]', error: null }

    const result = await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)
    expect(result).toBe(true)

    const note = await db.notes.get('conf-new-1')
    expect(note!.synced_at).not.toBeNull()
  })

  it('version is included in push payload', async () => {
    await db.notes.add({
      id: 'ver-payload-1',
      content: '<p>Test</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 7,
    })

    let capturedNotes: Record<string, unknown>[] = []
    mockRpcHandler = (args) => {
      capturedNotes = args.notes as Record<string, unknown>[]
      return { data: '[]', error: null }
    }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    expect(capturedNotes).toHaveLength(1)
    // Version starts at 7 in DB, gets bumped to 8 on push
    expect(capturedNotes[0].version).toBe(8)
    expect(capturedNotes[0].id).toBe('ver-payload-1')
  })

  it('is_pinned is included in push payload', async () => {
    await db.notes.add({
      id: 'pin-payload-1',
      content: '<p>Pinned note</p>',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: true,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    let capturedNotes: Record<string, unknown>[] = []
    mockRpcHandler = (args) => {
      capturedNotes = args.notes as Record<string, unknown>[]
      return { data: '[]', error: null }
    }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    expect(capturedNotes).toHaveLength(1)
    expect(capturedNotes[0].id).toBe('pin-payload-1')
    expect(capturedNotes[0].is_pinned).toBe(true)
  })

  it('toggling pin marks note dirty and syncs with correct is_pinned value', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>Some content</p>')

    // First push to sync the note
    mockRpcResult = { data: '[]', error: null }
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    // Small delay to ensure togglePinNote's updated_at is strictly after synced_at
    await new Promise(resolve => setTimeout(resolve, 5))

    // Now toggle pin — this should mark the note dirty again
    await togglePinNote(note.id)
    const pinned = await db.notes.get(note.id)
    expect(pinned!.is_pinned).toBe(true)

    // The note should be dirty (updated_at > synced_at)
    expect(new Date(pinned!.updated_at) > new Date(pinned!.synced_at!)).toBe(true)

    // Push again and verify is_pinned=true is in the payload
    let capturedNotes: Record<string, unknown>[] = []
    mockRpcHandler = (args) => {
      capturedNotes = args.notes as Record<string, unknown>[]
      return { data: '[]', error: null }
    }

    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    expect(capturedNotes).toHaveLength(1)
    expect(capturedNotes[0].is_pinned).toBe(true)
  })
})

// ===== Server image cleanup on note delete =====

describe('Server image cleanup on note delete', () => {
  it('cleans up server images when a deleted note is pushed', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>Note with images</p>')

    // First push to sync the note
    mockRpcResult = { data: '[]', error: null }
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    // Now delete the note
    await deleteNote(note.id)

    // Set up mock to return image records when cleanup queries the images table
    mockSelectResult = {
      data: [
        { storage_path: 'user-1/img-1' },
        { storage_path: 'user-1/img-2' },
      ],
      error: null,
    }

    // Push the deleted note
    mockCalls = []
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    // Verify that the images table was queried for the deleted note's images
    const imageSelectCalls = mockCalls.filter(c => c.table === 'images' && c.method === 'select')
    expect(imageSelectCalls.length).toBeGreaterThan(0)

    // Verify that a delete was issued on the images table
    const imageDeleteCalls = mockCalls.filter(c => c.table === 'images' && c.method === 'delete')
    expect(imageDeleteCalls.length).toBeGreaterThan(0)

    // Verify storage cleanup was called with the correct paths
    // Wait a tick for the fire-and-forget storage cleanup
    await new Promise(resolve => setTimeout(resolve, 10))
    expect(mockStorageRemoveCalls.length).toBeGreaterThan(0)
    expect(mockStorageRemoveCalls[0]).toEqual(['user-1/img-1', 'user-1/img-2'])
  })

  it('skips image cleanup when deleted note has no server images', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>Note without images</p>')

    // First push to sync the note
    mockRpcResult = { data: '[]', error: null }
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    // Now delete the note
    await deleteNote(note.id)

    // No images on server
    mockSelectResult = { data: [], error: null }

    // Push the deleted note
    mockCalls = []
    await pushOnly('user-1', undefined, undefined, MOCK_TOKEN)

    // No delete call on images table since there are no images
    const imageDeleteCalls = mockCalls.filter(c => c.table === 'images' && c.method === 'delete')
    expect(imageDeleteCalls).toHaveLength(0)

    // No storage cleanup
    expect(mockStorageRemoveCalls).toHaveLength(0)
  })
})

// ===== Single-device durability =====

describe('Single-device durability', () => {
  async function addNote(overrides: Partial<import('../db/dexie').Note> & { id: string }) {
    await db.notes.add({
      content: '<p>Content</p>',
      custom_title: null,
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
      ...overrides,
    })
  }

  function capturePushes() {
    const pushed: Record<string, unknown>[] = []
    mockRpcHandler = (args) => {
      pushed.push(...((args.notes ?? []) as Record<string, unknown>[]))
      return { data: '[]', error: null }
    }
    return pushed
  }

  it('sync() flushes a note stranded by an earlier failed push', async () => {
    // Dirty from a previous session — nothing will edit it again
    await addNote({
      id: 'stranded-1',
      content: '<p>Written while offline</p>',
      updated_at: '2025-03-01T00:00:00Z',
      synced_at: null,
    })

    mockFetchResult = { data: [], error: null }
    const pushed = capturePushes()

    await sync('user-1', undefined, MOCK_TOKEN)

    expect(pushed.map(n => n.id)).toContain('stranded-1')
    const note = await db.notes.get('stranded-1')
    expect(note!.synced_at).toBe('2025-03-01T00:00:00Z')
  })

  it('pushes a previously synced note that the user cleared', async () => {
    await addNote({
      id: 'cleared-1',
      content: '',
      updated_at: '2025-03-01T00:00:00Z',
      synced_at: '2025-01-01T00:00:00Z',
      user_id: 'user-1',
    })

    const pushed = capturePushes()

    await pushOnly('user-1', undefined, 'cleared-1', MOCK_TOKEN)

    expect(pushed).toHaveLength(1)
    expect(pushed[0].content).toBe('')
    const note = await db.notes.get('cleared-1')
    expect(note!.synced_at).toBe('2025-03-01T00:00:00Z')
  })

  it('does not push a blank note that was never synced', async () => {
    await addNote({ id: 'blank-1', content: '<p></p>', synced_at: null })

    const pushed = capturePushes()

    await pushOnly('user-1', undefined, 'blank-1', MOCK_TOKEN)

    expect(pushed).toHaveLength(0)
    const note = await db.notes.get('blank-1')
    expect(note!.synced_at).toBeNull()
  })

  it('a version conflict is resolved in favour of the local copy', async () => {
    await addNote({
      id: 'conflict-heal-1',
      content: '<p>Local wins</p>',
      updated_at: '2025-03-01T00:00:00Z',
      synced_at: '2025-01-01T00:00:00Z',
      user_id: 'user-1',
      version: 2,
    })

    // Server rejects the first push, then accepts the retry
    let call = 0
    const pushedVersions: number[] = []
    mockRpcHandler = (args) => {
      const notes = (args.notes ?? []) as Record<string, unknown>[]
      pushedVersions.push(notes[0].version as number)
      call += 1
      if (call === 1) {
        return {
          data: [{ id: 'conflict-heal-1', version: 9, server_updated_at: '2025-02-01T00:00:00Z' }],
          error: null,
        }
      }
      return { data: '[]', error: null }
    }

    await pushOnly('user-1', undefined, 'conflict-heal-1', MOCK_TOKEN)

    // Retried above the server's version rather than being stranded as dirty
    expect(pushedVersions[1]).toBeGreaterThan(9)
    const note = await db.notes.get('conflict-heal-1')
    expect(note!.synced_at).toBe('2025-03-01T00:00:00Z')
    expect(note!.content).toBe('<p>Local wins</p>')
  })
})
