import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Sentry before importing captureError
vi.mock('@sentry/react', () => ({
  withScope: vi.fn((callback) => {
    const mockScope = {
      setTag: vi.fn(),
      setExtra: vi.fn(),
    }
    callback(mockScope)
    return mockScope
  }),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}))

import { captureError } from '../lib/errorReporting'
import * as Sentry from '@sentry/react'

describe('captureError', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends Error instances to Sentry via captureException', () => {
    const error = new Error('Test error')
    captureError(error, { source: 'test' })

    expect(Sentry.captureException).toHaveBeenCalledWith(error)
  })

  it('sends string errors to Sentry via captureMessage', () => {
    captureError('string error', { source: 'test' })

    expect(Sentry.captureMessage).toHaveBeenCalledWith('string error', 'error')
  })

  it('sets the error_source tag on the Sentry scope', () => {
    const error = new Error('Test')
    captureError(error, { source: 'sync.pushOnly' })

    expect(Sentry.withScope).toHaveBeenCalled()
    const scopeCallback = vi.mocked(Sentry.withScope).mock.calls[0][0] as unknown as (scope: { setTag: ReturnType<typeof vi.fn>; setExtra: ReturnType<typeof vi.fn> }) => void
    const mockScope = { setTag: vi.fn(), setExtra: vi.fn() }
    scopeCallback(mockScope)
    expect(mockScope.setTag).toHaveBeenCalledWith('error_source', 'sync.pushOnly')
  })

  it('sets extra context on the Sentry scope', () => {
    const error = new Error('Test')
    captureError(error, { source: 'test', extra: { noteId: 'abc', userId: '123' } })

    expect(Sentry.withScope).toHaveBeenCalled()
    const scopeCallback = vi.mocked(Sentry.withScope).mock.calls[0][0] as unknown as (scope: { setTag: ReturnType<typeof vi.fn>; setExtra: ReturnType<typeof vi.fn> }) => void
    const mockScope = { setTag: vi.fn(), setExtra: vi.fn() }
    scopeCallback(mockScope)
    expect(mockScope.setExtra).toHaveBeenCalledWith('noteId', 'abc')
    expect(mockScope.setExtra).toHaveBeenCalledWith('userId', '123')
  })

  it('does not set extras when none provided', () => {
    captureError(new Error('Test'), { source: 'test' })

    const scopeCallback = vi.mocked(Sentry.withScope).mock.calls[0][0] as unknown as (scope: { setTag: ReturnType<typeof vi.fn>; setExtra: ReturnType<typeof vi.fn> }) => void
    const mockScope = { setTag: vi.fn(), setExtra: vi.fn() }
    scopeCallback(mockScope)
    expect(mockScope.setExtra).not.toHaveBeenCalled()
  })

  it('handles non-Error objects gracefully', () => {
    captureError({ code: 404, message: 'Not found' }, { source: 'api' })

    expect(Sentry.captureMessage).toHaveBeenCalled()
    // Should convert to string representation
    const message = vi.mocked(Sentry.captureMessage).mock.calls[0][0]
    expect(typeof message).toBe('string')
  })

  it('handles null/undefined errors gracefully', () => {
    captureError(null, { source: 'test' })
    expect(Sentry.captureMessage).toHaveBeenCalledWith('null', 'error')

    captureError(undefined, { source: 'test' })
    expect(Sentry.captureMessage).toHaveBeenCalledWith('undefined', 'error')
  })
})
