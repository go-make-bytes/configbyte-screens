// Reading where a refusal points instead, from the Link header it carries; and a read
// answered "not signed in", the sign-in ending, which whoever listens is told of —
// not a refusal, not a failure, not a change. And what a change
// carries: no anti-forgery token.
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ApiError,
  ASSURANCE_TOO_LOW,
  del,
  get,
  isAssuranceTooLow,
  isSignInTooOld,
  post,
  postText,
  put,
  read,
  relatedLink,
  SIGN_IN_TOO_OLD,
  whenSignInEnds,
} from './api'

function answer(status: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => ({ code: 'err:x' }) }) as unknown as Response),
  )
}

function listen() {
  const ended = vi.fn()
  whenSignInEnds(ended)

  return ended
}

afterEach(() => {
  vi.unstubAllGlobals()
  whenSignInEnds(() => {})
})

describe('a read', () => {
  it('answered "not signed in" tells whoever listens, and still fails as it did', async () => {
    const ended = listen()
    answer(401)

    await expect(get('/x')).rejects.toMatchObject({ status: 401, code: 'err:x' })
    expect(ended).toHaveBeenCalledTimes(1)
  })

  it('of a file answered "not signed in" tells whoever listens, and hands the answer back', async () => {
    const ended = listen()
    answer(401)

    expect((await read('/x')).status).toBe(401)
    expect(ended).toHaveBeenCalledTimes(1)
  })

  it.each([200, 403, 404, 500, 502])('answered %i tells nobody', async (status) => {
    const ended = listen()
    answer(status)

    await get('/x').catch(() => undefined)
    expect(ended).not.toHaveBeenCalled()
  })

  it('that never arrives tells nobody', async () => {
    const ended = listen()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))

    await expect(get('/x')).rejects.toBeInstanceOf(TypeError)
    expect(ended).not.toHaveBeenCalled()
  })
})

// A change refused that way is said in the form that made it, where what was typed still is.
describe('a change answered "not signed in"', () => {
  it.each([
    ['a new thing', () => post('/x', {})],
    ['a replacement', () => put('/x', {})],
    ['a removal', () => del('/x')],
    ["a file's words", () => postText('/x', '{}')],
  ])('tells nobody when it is %s', async (_case, call) => {
    const ended = listen()
    answer(401)

    await expect(call()).rejects.toMatchObject({ status: 401 })
    expect(ended).not.toHaveBeenCalled()
  })
})

describe('the address a refusal names as related', () => {
  it.each([
    ['one related link', '<https://app.example.test/>; rel="related"', 'https://app.example.test/'],
    ['the relation unquoted', '<https://app.example.test/>; rel=related', 'https://app.example.test/'],
    ['among other links', '<https://docs.example.test/>; rel="help", <https://app.example.test/>; rel="related"', 'https://app.example.test/'],
    ['with more parameters after it', '<https://app.example.test/>; rel="related"; title="app"', 'https://app.example.test/'],
    ['only other relations', '<https://docs.example.test/>; rel="help"', ''],
    ['a relation that only starts the same', '<https://app.example.test/>; rel="relatedness"', ''],
    ['no header', null, ''],
  ])('%s', (_case, header, want) => {
    expect(relatedLink(header)).toBe(want)
  })
})

describe('the refusals of the deployment’s area', () => {
  it('knows a sign-in too old as a named refusal, keeping the shape of the error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 403, headers: new Headers(), json: async () => ({ code: SIGN_IN_TOO_OLD, title: 'sign in again' }) }) as unknown as Response),
    )
    const refused = await get('/x').catch((e: unknown) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused).toMatchObject({ status: 403, code: 'err:session:signInTooOld', message: 'sign in again', related: '' })
    expect(isSignInTooOld(refused)).toBe(true)
    expect(isAssuranceTooLow(refused)).toBe(false)
  })

  it('keeps the field list of a refusal, by name or number, and drops entries that name no field', async () => {
    const body = { code: 'err:membership:invalid', errors: [{ field: 'phone', reason: 'invalid' }, { field: 3, reason: 'invalid' }, { reason: 'x' }, 'junk'] }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 422, headers: new Headers(), json: async () => body }) as unknown as Response))
    const refused = await get('/x').catch((e: unknown) => e)
    expect(refused).toMatchObject({
      status: 422,
      errors: [
        { field: 'phone', reason: 'invalid' },
        { field: 3, reason: 'invalid' },
      ],
    })
  })

  it('knows a sign-in that is not the strongest as a named refusal of its own', () => {
    const refused = new ApiError(403, ASSURANCE_TOO_LOW, 'stronger')
    expect(isAssuranceTooLow(refused)).toBe(true)
    expect(isSignInTooOld(refused)).toBe(false)
  })

  it.each([
    ['the same code with another status', new ApiError(401, SIGN_IN_TOO_OLD, '')],
    ['another code', new ApiError(403, 'err:request:forbidden', '')],
    ['something that is not an error of the client', new Error(SIGN_IN_TOO_OLD)],
  ])('does not take %s for a sign-in too old', (_case, e) => {
    expect(isSignInTooOld(e)).toBe(false)
  })
})

describe('what a change carries', () => {
  it('sends no anti-forgery token, whatever cookie the page holds', async () => {
    document.cookie = 'configbyte_csrf=held-from-before'
    const sent: Record<string, string>[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      sent.push((init.headers ?? {}) as Record<string, string>)
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))

    await post('/x', {})
    await put('/x', {})
    await del('/x')
    await postText('/x', '{}')

    expect(sent).toHaveLength(4)
    for (const headers of sent) expect(Object.keys(headers)).not.toContain('X-CSRF-Token')
  })
})
