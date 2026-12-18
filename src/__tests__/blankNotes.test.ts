import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/dexie'
import { createNote, deleteNote, getNote } from '../hooks/useNotes'

beforeEach(async () => {
  await db.notes.clear()
})

/**
 * Helper: replicates the startup blank-note cleanup logic from App.tsx
 */
async function cleanupStaleBlankNotes(): Promise<string[]> {
  const allNotes = await db.notes
    .filter(note => !note.is_deleted)
    .toArray()

  const blankNotes = allNotes.filter(n => {
    const plainText = n.content.replace(/<[^>]*>/g, '').trim()
    return !plainText
  })

  const deletedIds: string[] = []

  if (blankNotes.length > 1) {
    const sorted = blankNotes.sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )
    // Delete all but the most recent
    for (const n of sorted.slice(1)) {
      await deleteNote(n.id)
      deletedIds.push(n.id)
    }
  }

  return deletedIds
}

/**
 * Helper: replicates the discardIfEmpty logic from App.tsx
 */
async function discardIfEmpty(noteId: string | null): Promise<boolean> {
  if (!noteId) return false
  const note = await getNote(noteId)
  if (note) {
    const plainText = note.content.replace(/<[^>]*>/g, '').trim()
    if (!plainText) {
      await deleteNote(noteId)
      return true
    }
  }
  return false
}

describe('Blank Note Cleanup on Startup', () => {
  it('does nothing when there are no blank notes', async () => {
    await db.notes.add({
      id: 'note-1',
      content: '<p>Hello</p>',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const deletedIds = await cleanupStaleBlankNotes()
    expect(deletedIds).toHaveLength(0)

    const remaining = await db.notes.filter(n => !n.is_deleted).toArray()
    expect(remaining).toHaveLength(1)
  })

  it('keeps a single blank note (the active note)', async () => {
    await db.notes.add({
      id: 'blank-1',
      content: '',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const deletedIds = await cleanupStaleBlankNotes()
    expect(deletedIds).toHaveLength(0)

    const remaining = await db.notes.filter(n => !n.is_deleted).toArray()
    expect(remaining).toHaveLength(1)
  })

  it('removes stale blank notes keeping only the most recent one', async () => {
    // Oldest blank
    await db.notes.add({
      id: 'blank-old',
      content: '',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Middle blank
    await db.notes.add({
      id: 'blank-mid',
      content: '<p></p>',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Newest blank — should be kept
    await db.notes.add({
      id: 'blank-new',
      content: '',
      created_at: '2026-01-03T00:00:00Z',
      updated_at: '2026-01-03T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const deletedIds = await cleanupStaleBlankNotes()
    expect(deletedIds).toHaveLength(2)
    expect(deletedIds).toContain('blank-old')
    expect(deletedIds).toContain('blank-mid')

    // Only the newest blank note survives (not soft-deleted)
    const remaining = await db.notes.filter(n => !n.is_deleted).toArray()
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe('blank-new')
  })

  it('does not touch notes with real content', async () => {
    await db.notes.add({
      id: 'real-1',
      content: '<p>Important note</p>',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // Two blank notes
    await db.notes.add({
      id: 'blank-1',
      content: '',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    await db.notes.add({
      id: 'blank-2',
      content: '<p></p>',
      created_at: '2026-01-03T00:00:00Z',
      updated_at: '2026-01-03T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const deletedIds = await cleanupStaleBlankNotes()
    expect(deletedIds).toHaveLength(1)

    const remaining = await db.notes.filter(n => !n.is_deleted).toArray()
    expect(remaining).toHaveLength(2) // real-1 + one blank
    expect(remaining.map(n => n.id).sort()).toEqual(['blank-2', 'real-1'])
  })

  it('ignores already-deleted blank notes', async () => {
    // Already soft-deleted
    await db.notes.add({
      id: 'already-deleted',
      content: '',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      is_deleted: true,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    // One active blank note
    await db.notes.add({
      id: 'active-blank',
      content: '',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
      is_deleted: false,
      is_pinned: false,
      synced_at: null,
      user_id: null,
      version: 1,
    })

    const deletedIds = await cleanupStaleBlankNotes()
    expect(deletedIds).toHaveLength(0) // Only one active blank, nothing to clean

    const active = await db.notes.filter(n => !n.is_deleted).toArray()
    expect(active).toHaveLength(1)
    expect(active[0].id).toBe('active-blank')
  })
})

describe('Discard If Empty', () => {
  it('deletes an empty note', async () => {
    const note = await createNote() // creates with empty content

    const deleted = await discardIfEmpty(note.id)
    expect(deleted).toBe(true)

    const after = await getNote(note.id)
    expect(after!.is_deleted).toBe(true)
  })

  it('deletes a note with only TipTap empty markup', async () => {
    const note = await createNote()
    await db.notes.update(note.id, { content: '<p></p>' })

    const deleted = await discardIfEmpty(note.id)
    expect(deleted).toBe(true)

    const after = await getNote(note.id)
    expect(after!.is_deleted).toBe(true)
  })

  it('deletes a note with whitespace-only content', async () => {
    const note = await createNote()
    await db.notes.update(note.id, { content: '<p>   </p>' })

    const deleted = await discardIfEmpty(note.id)
    expect(deleted).toBe(true)
  })

  it('keeps a note with real content', async () => {
    const note = await createNote()
    await db.notes.update(note.id, { content: '<p>Hello world</p>' })

    const deleted = await discardIfEmpty(note.id)
    expect(deleted).toBe(false)

    const after = await getNote(note.id)
    expect(after!.is_deleted).toBe(false)
    expect(after!.content).toBe('<p>Hello world</p>')
  })

  it('handles null noteId gracefully', async () => {
    const deleted = await discardIfEmpty(null)
    expect(deleted).toBe(false)
  })

  it('handles non-existent noteId gracefully', async () => {
    const deleted = await discardIfEmpty('does-not-exist')
    expect(deleted).toBe(false)
  })
})

describe('Empty Content Detection (shared logic)', () => {
  // Tests the hasRealContent check used in handleContentChange to decide
  // whether to trigger sync, and in discardIfEmpty / sync push filtering.

  function hasRealContent(content: string): boolean {
    return content.replace(/<[^>]*>/g, '').trim().length > 0
  }

  it('TipTap default empty paragraph has no real content', () => {
    expect(hasRealContent('<p></p>')).toBe(false)
  })

  it('multiple empty paragraphs have no real content', () => {
    expect(hasRealContent('<p></p><p></p><p></p>')).toBe(false)
  })

  it('paragraph with only whitespace has no real content', () => {
    expect(hasRealContent('<p>  \n  </p>')).toBe(false)
  })

  it('empty string has no real content', () => {
    expect(hasRealContent('')).toBe(false)
  })

  it('paragraph with text HAS real content', () => {
    expect(hasRealContent('<p>Hello</p>')).toBe(true)
  })

  it('heading with text HAS real content', () => {
    expect(hasRealContent('<h1>Title</h1>')).toBe(true)
  })

  it('mixed empty and non-empty paragraphs HAS real content', () => {
    expect(hasRealContent('<p></p><p>Content</p>')).toBe(true)
  })

  it('content with only a single character HAS real content', () => {
    expect(hasRealContent('<p>a</p>')).toBe(true)
  })
})

describe('Content Save and Discard Flow', () => {
  // Simulates the handleNewNote flow: flushPendingSave → discardIfEmpty

  it('empty note is discarded when user creates a new note', async () => {
    const note = await createNote()
    // Simulate TipTap init: content saved as <p></p>
    await db.notes.update(note.id, { content: '<p></p>' })

    // handleNewNote calls flushPendingSave (nothing pending) then discardIfEmpty
    const discarded = await discardIfEmpty(note.id)
    expect(discarded).toBe(true)
  })

  it('note with content survives when user creates a new note', async () => {
    const note = await createNote()
    // Simulate user typing and save flushing
    await db.notes.update(note.id, { content: '<p>My note content</p>' })

    const discarded = await discardIfEmpty(note.id)
    expect(discarded).toBe(false)

    const after = await getNote(note.id)
    expect(after!.content).toBe('<p>My note content</p>')
  })

  it('note where user deleted all text is discarded correctly', async () => {
    const note = await createNote()
    // User typed content
    await db.notes.update(note.id, { content: '<p>Hello</p>' })
    // User deleted all text — now saves empty content
    await db.notes.update(note.id, { content: '<p></p>' })

    const discarded = await discardIfEmpty(note.id)
    expect(discarded).toBe(true)
  })
})
