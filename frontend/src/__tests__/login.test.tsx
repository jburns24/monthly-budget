import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ChakraProvider } from '@chakra-ui/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import LoginPage from '../pages/LoginPage'
import AuthCallbackPage from '../pages/AuthCallbackPage'
import system from '../theme'

// Mock the auth API module to prevent real HTTP calls during tests
vi.mock('../api/auth', () => ({
  postAuthCallback: vi.fn(() => new Promise(() => {})),
}))

function renderWithProviders(ui: React.ReactElement, initialPath = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ChakraProvider value={system}>
        <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
      </ChakraProvider>
    </MemoryRouter>
  )
}

function mockWindowLocation(url: string) {
  const parsed = new URL(url)
  const replace = vi.fn()
  const locationMock = {
    href: parsed.href,
    origin: parsed.origin,
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    replace,
  }
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: locationMock,
  })
  return { locationMock, replace }
}

describe('LoginPage', () => {
  const originalLocation = window.location

  beforeEach(() => {
    sessionStorage.clear()
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id')
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    })
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('renders the app name heading', () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>
    )
    expect(screen.getByRole('heading', { name: /monthly budget/i })).toBeInTheDocument()
  })

  it('renders the "Sign in with Google" button', () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>
    )
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeInTheDocument()
  })

  it('redirects to https:// on non-local http:// origins on mount and on sign-in click', async () => {
    const { locationMock, replace } = mockWindowLocation('http://budget.theshire.club/login')
    const user = userEvent.setup()

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>
    )

    expect(replace).toHaveBeenCalledWith('https://budget.theshire.club/login')

    replace.mockClear()
    await user.click(screen.getByRole('button', { name: /sign in with google/i }))

    expect(replace).toHaveBeenCalledWith('https://budget.theshire.club/login')
    expect(locationMock.href).toBe('http://budget.theshire.club/login')
    expect(sessionStorage.getItem('pkce_code_verifier')).toBeNull()
  })

  it('does not redirect on http://localhost and initiates Google OAuth normally', async () => {
    const { locationMock, replace } = mockWindowLocation('http://localhost:5173/login')
    const user = userEvent.setup()

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>
    )

    expect(replace).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /sign in with google/i }))

    await waitFor(() => {
      expect(locationMock.href).toContain('https://accounts.google.com/o/oauth2/v2/auth?')
    })
    const authUrl = new URL(locationMock.href)
    expect(authUrl.searchParams.get('redirect_uri')).toBe('http://localhost:5173/auth/callback')
    expect(replace).not.toHaveBeenCalled()
  })

  it('does not redirect on https:// and initiates Google OAuth with https redirect_uri', async () => {
    const { locationMock, replace } = mockWindowLocation('https://budget.theshire.club/login')
    const user = userEvent.setup()

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>
    )

    expect(replace).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /sign in with google/i }))

    await waitFor(() => {
      expect(locationMock.href).toContain('https://accounts.google.com/o/oauth2/v2/auth?')
    })
    const authUrl = new URL(locationMock.href)
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'https://budget.theshire.club/auth/callback'
    )
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('AuthCallbackPage — error states', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.clearAllMocks()
  })

  it('shows error when Google returns an error param', () => {
    renderWithProviders(
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
      </Routes>,
      '/auth/callback?error=access_denied'
    )
    expect(screen.getByText(/cancelled or denied/i)).toBeInTheDocument()
  })

  it('shows error when state is missing from URL', () => {
    renderWithProviders(
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
      </Routes>,
      '/auth/callback?code=abc123'
    )
    expect(screen.getByText(/missing authorization code or state/i)).toBeInTheDocument()
  })

  it('shows error when state does not match sessionStorage', () => {
    sessionStorage.setItem('oauth_state', 'correct-state')
    sessionStorage.setItem('pkce_code_verifier', 'some-verifier')

    renderWithProviders(
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
      </Routes>,
      '/auth/callback?code=abc123&state=wrong-state'
    )
    expect(screen.getByText(/state mismatch/i)).toBeInTheDocument()
  })

  it('shows loading spinner when callback params are valid (API in-flight)', () => {
    sessionStorage.setItem('oauth_state', 'valid-state')
    sessionStorage.setItem('pkce_code_verifier', 'valid-verifier')

    renderWithProviders(
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
      </Routes>,
      '/auth/callback?code=auth-code&state=valid-state'
    )
    expect(screen.getByText(/signing you in/i)).toBeInTheDocument()
  })
})
