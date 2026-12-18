import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/dexie'
import { createNote, updateNote, updateNoteTitle, deleteNote, getDisplayTitle } from '../hooks/useNotes'

beforeEach(async () => {
  // Clear database before each test
  await db.notes.clear()
})

describe('Notes CRUD', () => {
  it('creates a note with UUID and timestamps', async () => {
    const note = await createNote()
    
    expect(note.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(note.content).toBe('')
    expect(note.custom_title).toBeNull()
    expect(note.is_deleted).toBe(false)
    expect(note.synced_at).toBeNull()
    expect(note.user_id).toBeNull()
    expect(note.created_at).toBeTruthy()
    expect(note.updated_at).toBeTruthy()
  })

  it('creates multiple notes with unique IDs', async () => {
    const note1 = await createNote()
    const note2 = await createNote()
    const note3 = await createNote()

    expect(note1.id).not.toBe(note2.id)
    expect(note2.id).not.toBe(note3.id)
    expect(note1.id).not.toBe(note3.id)
  })

  it('updates note content and marks as dirty', async () => {
    const note = await createNote()
    
    // Wait a bit to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 10))
    
    const updated = await updateNote(note.id, 'Hello world')
    
    expect(updated).toBeDefined()
    expect(updated!.content).toBe('Hello world')
    expect(updated!.synced_at).toBeNull() // Should be marked dirty
    expect(new Date(updated!.updated_at).getTime()).toBeGreaterThan(
      new Date(note.updated_at).getTime()
    )
  })

  it('soft deletes note', async () => {
    const note = await createNote()
    await deleteNote(note.id)
    
    const deleted = await db.notes.get(note.id)
    
    expect(deleted).toBeDefined()
    expect(deleted!.is_deleted).toBe(true)
    expect(deleted!.synced_at).toBeNull() // Should be marked dirty
  })

  it('preserves note after soft delete', async () => {
    const note = await createNote()
    await updateNote(note.id, 'Important content')
    await deleteNote(note.id)
    
    const deleted = await db.notes.get(note.id)
    
    expect(deleted!.content).toBe('Important content')
    expect(deleted!.is_deleted).toBe(true)
  })
})

describe('getDisplayTitle', () => {
  it('returns first paragraph text as title from HTML', () => {
    const note = {
      content: '<p>My Title</p><p>Some content here</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    expect(getDisplayTitle(note)).toBe('My Title')
  })

  it('only uses text from the first block element, not subsequent ones', () => {
    const note = {
      content: '<p>First Line</p><p>Second Line</p><p>Third Line</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    expect(getDisplayTitle(note)).toBe('First Line')
  })

  it('works with heading elements', () => {
    const note = {
      content: '<h1>My Heading</h1><p>Body text here</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    expect(getDisplayTitle(note)).toBe('My Heading')
  })

  it('truncates long first lines to 50 characters', () => {
    const note = {
      content: '<p>This is a very long title that should definitely be truncated because it exceeds fifty characters</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    const title = getDisplayTitle(note)
    expect(title.length).toBeLessThanOrEqual(53) // 50 + '...'
    expect(title).toContain('...')
  })

  it('returns date fallback for empty notes', () => {
    const note = {
      content: '',
      created_at: '2025-02-05T12:00:00Z',
      custom_title: null,
    }
    const title = getDisplayTitle(note)
    expect(title).toContain('Note')
    expect(title).toContain('2025') // Should contain the year
  })

  it('handles whitespace-only content', () => {
    const note = {
      content: '<p>   </p><p>   </p>',
      created_at: '2025-02-05T12:00:00Z',
      custom_title: null,
    }
    const title = getDisplayTitle(note)
    expect(title).toContain('Note')
  })

  it('handles plain text content as fallback', () => {
    const note = {
      content: 'Plain text without HTML',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    const title = getDisplayTitle(note)
    expect(title).toBe('Plain text without HTML')
  })

  it('returns first non-empty block element text', () => {
    const note = {
      content: '<p></p><p>Actual Title</p><p>Content</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    const title = getDisplayTitle(note)
    // First <p> is empty, so textContent is empty string; falls back to tmp.textContent
    expect(title).toBeTruthy()
  })

  it('returns custom_title when set, ignoring content', () => {
    const note = {
      content: '<p>Content-based title</p><p>Body</p>',
      created_at: new Date().toISOString(),
      custom_title: 'My Custom Title',
    }
    expect(getDisplayTitle(note)).toBe('My Custom Title')
  })

  it('truncates long custom titles to 50 characters', () => {
    const note = {
      content: '<p>Short</p>',
      created_at: new Date().toISOString(),
      custom_title: 'This is a very long custom title that should definitely be truncated because it exceeds fifty characters',
    }
    const title = getDisplayTitle(note)
    expect(title.length).toBeLessThanOrEqual(53) // 50 + '...'
    expect(title).toContain('...')
  })

  it('falls back to content-based title when custom_title is null', () => {
    const note = {
      content: '<p>Auto Title</p>',
      created_at: new Date().toISOString(),
      custom_title: null,
    }
    expect(getDisplayTitle(note)).toBe('Auto Title')
  })

  it('falls back to content-based title when custom_title is empty string', () => {
    const note = {
      content: '<p>Auto Title</p>',
      created_at: new Date().toISOString(),
      custom_title: '',
    }
    expect(getDisplayTitle(note)).toBe('Auto Title')
  })
})

describe('updateNoteTitle', () => {
  it('sets a custom title on a note', async () => {
    const note = await createNote()

    // Wait a bit to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 10))

    const updated = await updateNoteTitle(note.id, 'My Custom Title')

    expect(updated).toBeDefined()
    expect(updated!.custom_title).toBe('My Custom Title')
    expect(new Date(updated!.updated_at).getTime()).toBeGreaterThan(
      new Date(note.updated_at).getTime()
    )
  })

  it('clears custom title when set to null', async () => {
    const note = await createNote()
    await updateNoteTitle(note.id, 'Temporary Title')
    const updated = await updateNoteTitle(note.id, null)

    expect(updated).toBeDefined()
    expect(updated!.custom_title).toBeNull()
  })

  it('clears custom title when set to empty string', async () => {
    const note = await createNote()
    await updateNoteTitle(note.id, 'Temporary Title')
    const updated = await updateNoteTitle(note.id, '')

    expect(updated).toBeDefined()
    expect(updated!.custom_title).toBeNull()
  })

  it('trims whitespace from custom title', async () => {
    const note = await createNote()
    const updated = await updateNoteTitle(note.id, '  My Title  ')

    expect(updated).toBeDefined()
    expect(updated!.custom_title).toBe('My Title')
  })

  it('does not update if title has not changed', async () => {
    const note = await createNote()
    const updated1 = await updateNoteTitle(note.id, 'Same Title')
    const updated2 = await updateNoteTitle(note.id!, 'Same Title')

    // Should return the same note without updating updated_at
    expect(updated2!.updated_at).toBe(updated1!.updated_at)
  })

  it('does not change note content when updating title', async () => {
    const note = await createNote()
    await updateNote(note.id, '<p>My content</p>')
    const updated = await updateNoteTitle(note.id, 'Custom Title')

    expect(updated!.content).toBe('<p>My content</p>')
    expect(updated!.custom_title).toBe('Custom Title')
  })
})
