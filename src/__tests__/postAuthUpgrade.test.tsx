// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react'
import * as matchers from '@testing-library/jest-dom/matchers'

expect.extend(matchers)

// ---- Mock return values we can mutate per test ----
const mockAuthReturn = {
  user: null as { id: string; email: string } | null,
  session: null as { access_token: string } | null,
  loading: true,
  isPro: false,
  isAuthenticated: false,
  isReturningFromOAuth: false,
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
  updatePassword: vi.fn(),
  refreshProfile: vi.fn(),
  verifyCheckoutAndRefreshProfile: vi.fn(),
}

const mockSyncReturn = {
  status: 'idle' as string,
  sync: vi.fn(),
  debouncedSync: vi.fn(),
}

const mockNotes = [
  { id: 'note-1', content: '<p>Test note</p>', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), is_deleted: false, is_pinned: false, synced_at: null, user_id: null, version: 1 },
]

// ---- Mock all dependencies ----
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockAuthReturn,
}))

vi.mock('../hooks/useSync', () => ({
  useSync: () => mockSyncReturn,
}))

vi.mock('../hooks/useNotes', () => ({
  useNotes: () => mockNotes,
  createNote: vi.fn().mockResolvedValue({ id: 'new-note', content: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), is_deleted: false, is_pinned: false, synced_at: null, user_id: null, version: 1 }),
  updateNote: vi.fn(),
  getNote: vi.fn().mockResolvedValue({ id: 'note-1', content: '<p>Test note</p>' }),
  deleteNote: vi.fn(),
  deleteAllNotes: vi.fn(),
  getDisplayTitle: vi.fn().mockReturnValue('Test note'),
}))

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}))

vi.mock('../db/dexie', () => ({
  db: {
    notes: {
      filter: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    },
  },
}))

vi.mock('../lib/stripe', () => ({
  redirectToCheckout: vi.fn(),
}))

vi.mock('../lib/mixpanel', () => ({
  track: vi.fn(),
  AnalyticsEvents: {
    NOTE_OPENED: 'note_opened',
    NOTE_CREATED: 'note_created',
    NOTE_DELETED: 'note_deleted',
    ALL_NOTES_DELETED: 'all_notes_deleted',
    COMMAND_PALETTE_OPENED: 'command_palette_opened',
    SYNC_TRIGGERED: 'sync_triggered',
    SIGN_IN_STARTED: 'sign_in_started',
    SIGN_IN_COMPLETED: 'sign_in_completed',
    SIGN_UP_COMPLETED: 'sign_up_completed',
    SIGN_OUT: 'sign_out',
    THEME_TOGGLED: 'theme_toggled',
    UPGRADE_CLICKED: 'upgrade_clicked',
    SUBSCRIPTION_SCREEN_VIEWED: 'subscription_screen_viewed',
    SUBSCRIPTION_COMPLETED: 'subscription_completed',
    SETTINGS_OPENED: 'settings_opened',
    SUPPORT_CLICKED: 'support_clicked',
  },
}))

vi.mock('../lib/errorReporting', () => ({
  captureError: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {},
  isSupabaseConfigured: false,
}))

vi.mock('../components/Editor', () => ({
  Editor: () => <div data-testid="editor">Editor</div>,
}))

vi.mock('../components/CommandPalette', () => ({
  CommandPalette: () => null,
}))

vi.mock('../components/AuthScreen', () => ({
  AuthScreen: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="auth-screen">
      <button data-testid="auth-back" onClick={onBack}>Back</button>
    </div>
  ),
}))

vi.mock('../components/SettingsScreen', () => ({
  SettingsScreen: () => <div data-testid="settings-screen" />,
}))

vi.mock('../components/Toolbar', () => ({
  Toolbar: (props: {
    onSync: () => void
    isAuthenticated: boolean
  }) => (
    <div data-testid="toolbar">
      <button data-testid="sync-button" onClick={props.onSync}>
        Sync
      </button>
    </div>
  ),
}))

vi.mock('../components/StatusBar', () => ({
  StatusBar: () => null,
}))

import App from '../App'

function setAuthState(overrides: Partial<typeof mockAuthReturn>) {
  Object.assign(mockAuthReturn, overrides)
}

function resetAuthState() {
  Object.assign(mockAuthReturn, {
    user: null,
    session: null,
    loading: true,
    isPro: false,
    isAuthenticated: false,
    isReturningFromOAuth: false,
  })
}

beforeEach(() => {
  cleanup()
  resetAuthState()
  mockSyncReturn.status = 'idle'
  mockSyncReturn.sync.mockClear()
  vi.clearAllMocks()
})

describe('Post-auth sync (free for everyone)', () => {
  it('syncs after Google OAuth without a paywall', async () => {
    setAuthState({
      loading: true,
      isReturningFromOAuth: true,
      isAuthenticated: false,
    })

    const { rerender, unmount } = render(<App />)
    expect(screen.getByText('Signing you in...')).toBeInTheDocument()

    setAuthState({
      loading: false,
      isReturningFromOAuth: true,
      isAuthenticated: true,
      isPro: false,
      user: { id: 'user-1', email: 'test@example.com' },
      session: { access_token: 'token-123' },
    })

    await act(async () => {
      rerender(<App />)
    })

    expect(screen.getByTestId('toolbar')).toBeInTheDocument()
    expect(screen.queryByTestId('auth-screen')).not.toBeInTheDocument()
    expect(mockSyncReturn.sync).toHaveBeenCalled()

    unmount()
  })

  it('shows auth screen when an unauthenticated user clicks sync', async () => {
    setAuthState({
      loading: false,
      isAuthenticated: false,
      isReturningFromOAuth: false,
    })

    const { unmount } = render(<App />)
    expect(screen.getByTestId('toolbar')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('sync-button'))
    expect(screen.getByTestId('auth-screen')).toBeInTheDocument()

    unmount()
  })

  it('triggers sync when a signed-in user clicks sync', async () => {
    setAuthState({
      loading: false,
      isAuthenticated: true,
      isPro: false,
      isReturningFromOAuth: false,
      user: { id: 'user-4', email: 'free@example.com' },
      session: { access_token: 'token-000' },
    })

    let unmount: () => void
    await act(async () => {
      const result = render(<App />)
      unmount = result.unmount
    })

    expect(screen.getByTestId('toolbar')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('sync-button'))
    expect(mockSyncReturn.sync).toHaveBeenCalled()
    expect(screen.queryByTestId('auth-screen')).not.toBeInTheDocument()

    unmount!()
  })
})
