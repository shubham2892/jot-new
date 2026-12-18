import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/dexie'
import { saveImage, resolveImageUrls, persistImageUrls, deleteImagesForNote, IMAGE_URL_PREFIX } from '../db/images'

describe('Image Storage', () => {
  beforeEach(async () => {
    await db.images.clear()
    await db.notes.clear()
  })

  describe('saveImage', () => {
    it('saves an image to IndexedDB and returns an ID', async () => {
      const blob = new Blob(['test-image-data'], { type: 'image/png' })
      const id = await saveImage('note-123', blob, 'image/png')

      expect(id).toBeTruthy()
      expect(typeof id).toBe('string')

      const record = await db.images.get(id)
      expect(record).toBeTruthy()
      expect(record!.note_id).toBe('note-123')
      expect(record!.mime_type).toBe('image/png')
      expect(record!.size).toBe(blob.size)
      expect(record!.synced_at).toBeNull()
    })

    it('saves multiple images with unique IDs', async () => {
      const blob1 = new Blob(['image-1'], { type: 'image/png' })
      const blob2 = new Blob(['image-2'], { type: 'image/jpeg' })

      const id1 = await saveImage('note-1', blob1, 'image/png')
      const id2 = await saveImage('note-1', blob2, 'image/jpeg')

      expect(id1).not.toBe(id2)
    })

    it('stores the blob data correctly', async () => {
      const data = new Uint8Array([137, 80, 78, 71]) // PNG magic bytes
      const blob = new Blob([data], { type: 'image/png' })
      const id = await saveImage('note-1', blob, 'image/png')

      const record = await db.images.get(id)
      expect(record!.data).toBeInstanceOf(Blob)
      expect(record!.data.size).toBe(4)
    })
  })

  describe('deleteImagesForNote', () => {
    it('deletes all images for a given note', async () => {
      const blob = new Blob(['data'], { type: 'image/png' })
      await saveImage('note-1', blob, 'image/png')
      await saveImage('note-1', blob, 'image/png')
      await saveImage('note-2', blob, 'image/png')

      expect(await db.images.where('note_id').equals('note-1').count()).toBe(2)

      await deleteImagesForNote('note-1')

      expect(await db.images.where('note_id').equals('note-1').count()).toBe(0)
      // note-2's image should still exist
      expect(await db.images.where('note_id').equals('note-2').count()).toBe(1)
    })

    it('does nothing for a note with no images', async () => {
      await deleteImagesForNote('nonexistent-note')
      // Should not throw
    })
  })

  describe('resolveImageUrls', () => {
    it('returns unchanged HTML when no yellowpad URLs present', async () => {
      const html = '<p>Hello world</p>'
      const result = await resolveImageUrls(html)
      expect(result.html).toBe(html)
      expect(result.blobUrls).toHaveLength(0)
    })

    it('resolves yellowpad:// URLs to blob: URLs for images in IndexedDB', async () => {
      const blob = new Blob(['image-data'], { type: 'image/png' })
      const id = await saveImage('note-1', blob, 'image/png')

      const html = `<p><img src="${IMAGE_URL_PREFIX}${id}"></p>`
      const result = await resolveImageUrls(html)

      expect(result.html).not.toContain('yellowpad://')
      expect(result.html).toContain('blob:')
      expect(result.blobUrls).toHaveLength(1)
    })

    it('leaves yellowpad:// URLs unchanged when image not found in IndexedDB', async () => {
      const html = `<p><img src="${IMAGE_URL_PREFIX}nonexistent-id"></p>`
      const result = await resolveImageUrls(html)

      // URL stays as yellowpad:// since image is not in local DB
      expect(result.html).toContain(IMAGE_URL_PREFIX)
    })
  })

  describe('persistImageUrls', () => {
    it('converts blob URLs back to yellowpad:// URLs using the mapping', () => {
      const blobToIdMap = new Map<string, string>()
      blobToIdMap.set('blob:http://localhost/abc-123', 'image-id-1')

      const html = '<p><img src="blob:http://localhost/abc-123"></p>'
      const result = persistImageUrls(html, blobToIdMap)

      expect(result).toBe(`<p><img src="${IMAGE_URL_PREFIX}image-id-1"></p>`)
      expect(result).not.toContain('blob:')
    })

    it('handles multiple blob URLs in the same HTML', () => {
      const blobToIdMap = new Map<string, string>()
      blobToIdMap.set('blob:http://localhost/aaa', 'img-1')
      blobToIdMap.set('blob:http://localhost/bbb', 'img-2')

      const html = '<p><img src="blob:http://localhost/aaa"><img src="blob:http://localhost/bbb"></p>'
      const result = persistImageUrls(html, blobToIdMap)

      expect(result).toContain(`${IMAGE_URL_PREFIX}img-1`)
      expect(result).toContain(`${IMAGE_URL_PREFIX}img-2`)
      expect(result).not.toContain('blob:')
    })

    it('leaves HTML unchanged when no blob URLs match the map', () => {
      const blobToIdMap = new Map<string, string>()
      const html = '<p>Hello world</p>'
      expect(persistImageUrls(html, blobToIdMap)).toBe(html)
    })

    it('returns HTML unchanged for empty map', () => {
      const blobToIdMap = new Map<string, string>()
      const html = '<p><img src="blob:http://localhost/xyz"></p>'
      // blob URLs not in map should remain unchanged
      expect(persistImageUrls(html, blobToIdMap)).toBe(html)
    })
  })

  describe('roundtrip: persist then resolve', () => {
    it('converts blob -> yellowpad -> blob successfully', async () => {
      // 1. Save an image
      const blob = new Blob(['test'], { type: 'image/png' })
      const id = await saveImage('note-1', blob, 'image/png')

      // 2. Create HTML with yellowpad URL (as if persisted)
      const persistedHtml = `<p><img src="${IMAGE_URL_PREFIX}${id}"></p>`

      // 3. Resolve it
      const { html: resolvedHtml, blobUrls } = await resolveImageUrls(persistedHtml)
      expect(resolvedHtml).toContain('blob:')
      expect(blobUrls).toHaveLength(1)

      // 4. Persist it back
      const blobToIdMap = new Map<string, string>()
      blobToIdMap.set(blobUrls[0], id)
      const rePersistedHtml = persistImageUrls(resolvedHtml, blobToIdMap)

      expect(rePersistedHtml).toBe(persistedHtml)
    })
  })
})
