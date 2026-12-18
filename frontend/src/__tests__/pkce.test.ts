import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateCodeVerifier, generateCodeChallenge, generateState } from '../utils/pkce'

const RFC_7636_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk' // pragma: allowlist secret
const RFC_7636_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' // pragma: allowlist secret

describe('PKCE utilities', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('generateCodeVerifier returns a string of 43-128 characters', () => {
    const verifier = generateCodeVerifier()
    expect(verifier.length).toBeGreaterThanOrEqual(43)
    expect(verifier.length).toBeLessThanOrEqual(128)
  })

  it('generateCodeVerifier uses only base64url-safe characters', () => {
    const verifier = generateCodeVerifier()
    expect(verifier).toMatch(/^[A-Za-z0-9\-_]+$/)
  })

  it('generateCodeVerifier produces a different value on each call', () => {
    const v1 = generateCodeVerifier()
    const v2 = generateCodeVerifier()
    expect(v1).not.toBe(v2)
  })

  it('generateCodeChallenge produces correct SHA-256 base64url hash with crypto.subtle (RFC 7636 test vector)', async () => {
    const digestSpy = vi.spyOn(globalThis.crypto.subtle, 'digest')
    const challenge = await generateCodeChallenge(RFC_7636_VERIFIER)
    expect(digestSpy).toHaveBeenCalledTimes(1)
    expect(challenge).toBe(RFC_7636_CHALLENGE)
  })

  it('generateCodeChallenge falls back to js-sha256 when crypto.subtle is unavailable (RFC 7636 test vector)', async () => {
    vi.stubGlobal('crypto', {
      getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto),
      subtle: undefined,
    })

    const challenge = await generateCodeChallenge(RFC_7636_VERIFIER)
    expect(challenge).toBe(RFC_7636_CHALLENGE)
  })

  it('generateCodeChallenge produces identical output with and without crypto.subtle', async () => {
    const verifier = generateCodeVerifier()
    const subtleChallenge = await generateCodeChallenge(verifier)

    vi.stubGlobal('crypto', {
      getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto),
      subtle: undefined,
    })
    const fallbackChallenge = await generateCodeChallenge(verifier)

    expect(fallbackChallenge).toBe(subtleChallenge)
  })

  it('generateCodeChallenge output contains no base64 padding', async () => {
    const verifier = generateCodeVerifier()
    const challenge = await generateCodeChallenge(verifier)
    expect(challenge).not.toContain('=')
    expect(challenge).not.toContain('+')
    expect(challenge).not.toContain('/')
  })

  it('generateState returns a non-empty base64url string', () => {
    const state = generateState()
    expect(state.length).toBeGreaterThan(0)
    expect(state).toMatch(/^[A-Za-z0-9\-_]+$/)
  })

  it('generateState produces a different value on each call', () => {
    const s1 = generateState()
    const s2 = generateState()
    expect(s1).not.toBe(s2)
  })
})
