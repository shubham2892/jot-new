import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '../db/dexie'
import { isContentEmpty, shouldWarnBeforeUnload } from '../db/sync'

// Mock Supabase client
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [], error: null }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    })),
  },
  isSupabaseConfigured: true,
}))

beforeEach(async () => {
  await db.notes.clear()
})

describe('Sync Logic - Dirty Note Detection', () => {
  it('identifies notes that have never synced', async () => {
    await db.notes.add({
      id: 'test-1',
      content: 'Test content',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_pinned: false,
      synced_at: null, // Never synced
      user_id: null,
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n => !n.synced_at)

    expect(dirty).toHaveLength(1)
    expect(dirty[0].id).toBe('test-1')
  })

  it('identifies notes modified after sync', async () => {
    const syncedAt = '2025-01-01T00:00:00Z'
    const updatedAt = '2025-02-01T00:00:00Z'

    await db.notes.add({
      id: 'test-2',
      content: 'Modified content',
      created_at: syncedAt,
      updated_at: updatedAt,
      is_deleted: false,
      is_pinned: false,
      synced_at: syncedAt,
      user_id: 'user-1',
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      !n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)
    )

    expect(dirty).toHaveLength(1)
    expect(dirty[0].id).toBe('test-2')
  })

  it('excludes notes that are synced and unchanged', async () => {
    const timestamp = '2025-02-01T00:00:00Z'

    await db.notes.add({
      id: 'test-3',
      content: 'Synced content',
      created_at: timestamp,
      updated_at: timestamp,
      is_deleted: false,
      is_pinned: false,
      synced_at: timestamp, // Same as updated_at
      user_id: 'user-1',
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      !n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)
    )

    expect(dirty).toHaveLength(0)
  })
})

describe('Sync Logic - Conflict Resolution', () => {
  it('last-write-wins: newer remote overwrites local', () => {
    const localNote = {
      id: 'conflict-1',
      content: 'Local version',
      updated_at: '2025-01-01T00:00:00Z',
    }
    const remoteNote = {
      id: 'conflict-1',
      content: 'Remote version',
      updated_at: '2025-02-01T00:00:00Z',
    }

    const shouldUpdate = new Date(remoteNote.updated_at) > new Date(localNote.updated_at)
    expect(shouldUpdate).toBe(true)
  })

  it('last-write-wins: newer local is preserved', () => {
    const localNote = {
      id: 'conflict-2',
      content: 'Local version',
      updated_at: '2025-02-01T00:00:00Z',
    }
    const remoteNote = {
      id: 'conflict-2',
      content: 'Remote version',
      updated_at: '2025-01-01T00:00:00Z',
    }

    const shouldUpdate = new Date(remoteNote.updated_at) > new Date(localNote.updated_at)
    expect(shouldUpdate).toBe(false)
  })

  it('same timestamp: no update needed', () => {
    const timestamp = '2025-02-01T00:00:00Z'
    const localNote = {
      id: 'conflict-3',
      content: 'Same content',
      updated_at: timestamp,
    }
    const remoteNote = {
      id: 'conflict-3',
      content: 'Same content',
      updated_at: timestamp,
    }

    const shouldUpdate = new Date(remoteNote.updated_at) > new Date(localNote.updated_at)
    expect(shouldUpdate).toBe(false)
  })
})

describe('Sync Logic - Merge Strategy', () => {
  it('new remote notes are added locally', async () => {
    // Simulate empty local, remote has notes
    const remoteNotes = [
      {
        id: 'remote-1',
        content: 'Remote note 1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        is_deleted: false,
        is_pinned: false,
        user_id: 'user-1',
        version: 1,
      },
    ]

    // Check that local doesn't have this note
    const localBefore = await db.notes.get('remote-1')
    expect(localBefore).toBeUndefined()

    // Simulate pull: add remote note to local
    for (const remote of remoteNotes) {
      const local = await db.notes.get(remote.id)
      if (!local) {
        await db.notes.put({
          ...remote,
          synced_at: new Date().toISOString(),
        })
      }
    }

    // Verify note was added
    const localAfter = await db.notes.get('remote-1')
    expect(localAfter).toBeDefined()
    expect(localAfter!.content).toBe('Remote note 1')
  })

  it('local notes are preserved during merge', async () => {
    // Add local note first
    await db.notes.add({
      id: 'local-1',
      content: 'Local note',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Simulate remote notes (different IDs)
    const remoteNotes = [
      {
        id: 'remote-1',
        content: 'Remote note',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        is_deleted: false,
        is_pinned: false,
        user_id: 'user-1',
        version: 1,
      },
    ]

    // Add remote notes
    for (const remote of remoteNotes) {
      const local = await db.notes.get(remote.id)
      if (!local) {
        await db.notes.put({
          ...remote,
          synced_at: new Date().toISOString(),
        })
      }
    }

    // Verify both notes exist
    const allNotes = await db.notes.toArray()
    expect(allNotes).toHaveLength(2)

    const localNote = await db.notes.get('local-1')
    const remoteNote = await db.notes.get('remote-1')

    expect(localNote).toBeDefined()
    expect(remoteNote).toBeDefined()
  })
})

describe('isContentEmpty', () => {
  it('returns true for empty string', () => {
    expect(isContentEmpty('')).toBe(true)
  })

  it('returns true for TipTap default empty paragraph', () => {
    expect(isContentEmpty('<p></p>')).toBe(true)
  })

  it('returns true for nested empty HTML tags', () => {
    expect(isContentEmpty('<p></p><p></p>')).toBe(true)
  })

  it('returns true for whitespace-only HTML content', () => {
    expect(isContentEmpty('<p>   </p>')).toBe(true)
  })

  it('returns true for empty heading tags', () => {
    expect(isContentEmpty('<h1></h1>')).toBe(true)
  })

  it('returns false for content with visible text', () => {
    expect(isContentEmpty('<p>Hello</p>')).toBe(false)
  })

  it('returns false for content with text in nested tags', () => {
    expect(isContentEmpty('<p><strong>Bold text</strong></p>')).toBe(false)
  })

  it('returns false for plain text content', () => {
    expect(isContentEmpty('Just plain text')).toBe(false)
  })
})

describe('Sync Logic - Blank Note Filtering', () => {
  it('excludes blank notes from dirty detection', async () => {
    // Add a blank note (never synced)
    await db.notes.add({
      id: 'blank-1',
      content: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Add a blank note with TipTap empty markup
    await db.notes.add({
      id: 'blank-2',
      content: '<p></p>',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      (!n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)) &&
      (!isContentEmpty(n.content) || n.is_deleted)
    )

    expect(dirty).toHaveLength(0)
  })

  it('includes notes with real content in dirty detection', async () => {
    await db.notes.add({
      id: 'real-1',
      content: '<p>Hello world</p>',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      (!n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)) &&
      (!isContentEmpty(n.content) || n.is_deleted)
    )

    expect(dirty).toHaveLength(1)
    expect(dirty[0].id).toBe('real-1')
  })

  it('includes deleted blank notes in dirty detection (for server deletion)', async () => {
    // A deleted note must still be synced so the server knows to delete it
    await db.notes.add({
      id: 'deleted-blank',
      content: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: true,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      (!n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)) &&
      (!isContentEmpty(n.content) || n.is_deleted)
    )

    expect(dirty).toHaveLength(1)
    expect(dirty[0].id).toBe('deleted-blank')
  })

  it('filters correctly with a mix of blank, real, and deleted notes', async () => {
    const now = new Date().toISOString()

    // Blank note — should be excluded
    await db.notes.add({
      id: 'blank', content: '<p></p>', created_at: now, updated_at: now,
      is_deleted: false, is_pinned: false, synced_at: null, user_id: null, version: 1,
    })

    // Real note — should be included
    await db.notes.add({
      id: 'real', content: '<p>Some content</p>', created_at: now, updated_at: now,
      is_deleted: false, is_pinned: false, synced_at: null, user_id: null, version: 1,
    })

    // Deleted note — should be included
    await db.notes.add({
      id: 'deleted', content: '', created_at: now, updated_at: now,
      is_deleted: true, is_pinned: false, synced_at: null, user_id: null, version: 1,
    })

    // Already synced, unchanged — should be excluded
    await db.notes.add({
      id: 'synced', content: '<p>Synced</p>', created_at: now, updated_at: now,
      is_deleted: false, is_pinned: false, synced_at: now, user_id: 'user-1', version: 1,
    })

    const allNotes = await db.notes.toArray()
    const dirty = allNotes.filter(n =>
      (!n.synced_at || new Date(n.updated_at) > new Date(n.synced_at)) &&
      (!isContentEmpty(n.content) || n.is_deleted)
    )

    expect(dirty).toHaveLength(2)
    const dirtyIds = dirty.map(n => n.id).sort()
    expect(dirtyIds).toEqual(['deleted', 'real'])
  })
})

describe('shouldWarnBeforeUnload', () => {
  it('warns when status is unsynced', () => {
    expect(shouldWarnBeforeUnload('unsynced')).toBe(true)
  })

  it('warns when status is syncing', () => {
    expect(shouldWarnBeforeUnload('syncing')).toBe(true)
  })

  it('does not warn when status is idle', () => {
    expect(shouldWarnBeforeUnload('idle')).toBe(false)
  })

  it('does not warn when status is success', () => {
    expect(shouldWarnBeforeUnload('success')).toBe(false)
  })

  it('does not warn when status is error', () => {
    expect(shouldWarnBeforeUnload('error')).toBe(false)
  })
})
