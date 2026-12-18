import { describe, it, expect } from 'vitest'
import { getDisplayTitle } from '../hooks/useNotes'
import { isContentEmpty } from '../db/sync'

describe('getDisplayTitle', () => {
  it('extracts text from a paragraph', () => {
    expect(getDisplayTitle({ content: '<p>Hello world</p>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('Hello world')
  })

  it('extracts text from h1', () => {
    expect(getDisplayTitle({ content: '<h1>My Heading</h1><p>Body text</p>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('My Heading')
  })

  it('extracts text from h2', () => {
    expect(getDisplayTitle({ content: '<h2>Sub Heading</h2>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('Sub Heading')
  })

  it('extracts text from h3', () => {
    expect(getDisplayTitle({ content: '<h3>H3 Title</h3>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('H3 Title')
  })

  it('extracts text from list item', () => {
    expect(getDisplayTitle({ content: '<li>List item text</li>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('List item text')
  })

  it('extracts text from blockquote', () => {
    expect(getDisplayTitle({ content: '<blockquote>Quoted text</blockquote>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('Quoted text')
  })

  it('truncates titles longer than 50 characters', () => {
    const longText = 'A'.repeat(60)
    const result = getDisplayTitle({ content: `<p>${longText}</p>`, created_at: '2024-01-01T00:00:00Z', custom_title: null })
    expect(result).toBe('A'.repeat(50) + '...')
    expect(result.length).toBe(53)
  })

  it('does not truncate titles at exactly 50 characters', () => {
    const text = 'A'.repeat(50)
    expect(getDisplayTitle({ content: `<p>${text}</p>`, created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe(text)
  })

  it('falls back to date for empty content', () => {
    const result = getDisplayTitle({ content: '', created_at: '2024-01-15T00:00:00Z', custom_title: null })
    expect(result).toMatch(/^Note \d/)
  })

  it('falls back to date for whitespace-only content', () => {
    const result = getDisplayTitle({ content: '<p>   </p>', created_at: '2024-01-15T00:00:00Z', custom_title: null })
    expect(result).toMatch(/^Note \d/)
  })

  it('strips nested HTML tags from title', () => {
    expect(getDisplayTitle({ content: '<p>Hello <strong>bold</strong> world</p>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('Hello bold world')
  })

  it('strips inline code from title', () => {
    expect(getDisplayTitle({ content: '<p>Use <code>const</code> keyword</p>', created_at: '2024-01-01T00:00:00Z', custom_title: null }))
      .toBe('Use const keyword')
  })

  it('handles content with only images (no text)', () => {
    const result = getDisplayTitle({
      content: '<p><img src="yellowpad://image/abc-123"></p>',
      created_at: '2024-01-15T00:00:00Z',
      custom_title: null,
    })
    expect(result).toMatch(/^Note \d/)
  })

  it('ignores image tags and extracts surrounding text', () => {
    expect(getDisplayTitle({
      content: '<p>Photo: <img src="yellowpad://image/abc">nice</p>',
      created_at: '2024-01-01T00:00:00Z',
      custom_title: null,
    })).toBe('Photo: nice')
  })

  it('falls back to date when first paragraph is empty', () => {
    // The regex matches the first block element — if it's empty, falls back to date
    const result = getDisplayTitle({
      content: '<p></p><p>Second paragraph</p>',
      created_at: '2024-01-01T00:00:00Z',
      custom_title: null,
    })
    expect(result).toMatch(/^Note \d/)
  })
})

describe('isContentEmpty', () => {
  it('returns true for empty string', () => {
    expect(isContentEmpty('')).toBe(true)
  })

  it('returns true for null/undefined-like content', () => {
    expect(isContentEmpty(null as unknown as string)).toBe(true)
    expect(isContentEmpty(undefined as unknown as string)).toBe(true)
  })

  it('returns true for empty paragraph tags', () => {
    expect(isContentEmpty('<p></p>')).toBe(true)
  })

  it('returns true for paragraph with only whitespace', () => {
    expect(isContentEmpty('<p>   </p>')).toBe(true)
  })

  it('returns true for nested empty tags', () => {
    expect(isContentEmpty('<p><br></p>')).toBe(true)
  })

  it('returns true for multiple empty paragraphs', () => {
    expect(isContentEmpty('<p></p><p></p><p></p>')).toBe(true)
  })

  it('returns false for content with text', () => {
    expect(isContentEmpty('<p>Hello</p>')).toBe(false)
  })

  it('returns false for content with only whitespace around real text', () => {
    expect(isContentEmpty('<p>  Hello  </p>')).toBe(false)
  })

  it('returns false for heading content', () => {
    expect(isContentEmpty('<h1>Title</h1>')).toBe(false)
  })

  it('returns false for list content', () => {
    expect(isContentEmpty('<ul><li>Item</li></ul>')).toBe(false)
  })

  it('handles content with HTML entities', () => {
    // &nbsp; becomes a non-breaking space character when rendered,
    // but as raw text it's still characters
    expect(isContentEmpty('<p>&nbsp;</p>')).toBe(false)
  })
})
