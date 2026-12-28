// The rules of the quiet ask and the kept address, by themselves.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { keptRoute, quietSignIn, QUIET_WAIT_MS, RETURN_SETTLE_MS, whenReturned, withoutMarker } from './quiet'

const quiet = quietSignIn('test')
const stub = { template: '<div />' }
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: stub },
    { path: '/things/:id', component: stub },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

const at = (address: string) => window.history.replaceState(null, '', address)
const later = () => vi.advanceTimersByTime(QUIET_WAIT_MS)

beforeEach(() => {
  window.sessionStorage.clear()
  at('/')
  vi.useFakeTimers({ toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('whether to ask', () => {
  it('asks a fresh tab once when it is opened, and not again when it is loaded again', () => {
    expect(quiet.claim('opened')).toBe(true)
    later()
    expect(quiet.claim('opened')).toBe(false)
    expect(quiet.claim('ended')).toBe(false)
  })

  it('asks again on coming back to the tab, but not within ten seconds of the last ask', () => {
    expect(quiet.claim('opened')).toBe(true)
    vi.advanceTimersByTime(QUIET_WAIT_MS - 1)
    expect(quiet.claim('returned')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(quiet.claim('returned')).toBe(true)
    expect(quiet.claim('returned')).toBe(false)
  })

  it('asks when the sign-in ends after somebody was signed in', () => {
    quiet.claim('opened')
    later()
    quiet.signedIn('sub:1')
    expect(quiet.claim('ended')).toBe(true)
  })

  it('counts a marked return as the ask already made', () => {
    quiet.refused()
    expect(quiet.claim('opened')).toBe(false)
    expect(quiet.claim('returned')).toBe(true)
  })

  it('never asks after this tab signed out, until somebody is signed in', () => {
    quiet.signedOut()
    for (const when of ['opened', 'ended', 'returned'] as const) {
      later()
      expect(quiet.claim(when)).toBe(false)
    }
    quiet.signedIn('sub:1')
    expect(quiet.claim('ended')).toBe(true)
  })

  it('never asks while the address says how a sign-in went wrong', () => {
    for (const marker of ['cancelled', 'not_member', 'provider_error', 'workspace_gone', 'network']) {
      at(`/?error=${marker}`)
      expect(quiet.claim('returned')).toBe(false)
    }
    at('/?error=signin_required')
    expect(quiet.claim('returned')).toBe(true)
  })

  it('never asks in a frame', () => {
    vi.stubGlobal('top', {})
    expect(quiet.claim('opened')).toBe(false)
  })

  it('never asks where session storage is refused', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(quiet.claim('opened')).toBe(false)
    later()
    expect(quiet.claim('returned')).toBe(false)
    expect(() => quiet.keep('/things/1')).not.toThrow()
    expect(quiet.signedIn('sub:1')).toBeNull()
  })
})

describe('the kept address', () => {
  it('is answered once, with its query and hash and without a marker', () => {
    quiet.keep('/things/5?tab=a&error=signin_required#note')
    expect(quiet.signedIn('sub:1')).toBe('/things/5?tab=a#note')
    expect(quiet.signedIn('sub:1')).toBeNull()
  })

  it('is not replaced by the start page the sign-in came back to', () => {
    quiet.keep('/things/5')
    quiet.keep('/?error=signin_required')
    expect(quiet.signedIn('sub:1')).toBe('/things/5')
  })

  it('is not given to another person', () => {
    quiet.signedIn('sub:1')
    quiet.keep('/things/5')
    expect(quiet.signedIn('sub:2')).toBeNull()
    quiet.keep('/things/6')
    expect(quiet.signedIn('sub:2')).toBe('/things/6')
  })

  it('keeps no name of the person', () => {
    quiet.signedIn('sub:01ARZ3')
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain('01ARZ3')
  })

  it('is forgotten on sign-out and when dropped', () => {
    quiet.keep('/things/5')
    quiet.signedOut()
    expect(quiet.signedIn('sub:1')).toBeNull()
    quiet.keep('/things/5')
    quiet.drop()
    expect(quiet.signedIn('sub:1')).toBeNull()
  })

  it('is taken back only when it is an address of the app', () => {
    expect(keptRoute(router, '/things/5?a=1#b')).toBe('/things/5?a=1#b')
    for (const hostile of ['//evil.test', '/\\evil.test', '/\t/evil.test', 'https://evil.test/', 'javascript:alert(1)', 'things/5', '/no/such/page', '']) {
      expect(keptRoute(router, hostile), hostile).toBeNull()
    }
    expect(keptRoute(router, null)).toBeNull()
  })

  it('loses only the marker', () => {
    expect(withoutMarker('/things?error=expired&q=1')).toBe('/things?q=1')
    expect(withoutMarker('/things?q=a%20b')).toBe('/things?q=a%20b')
  })
})

describe('the sign-in that ended', () => {
  const stored = () => window.sessionStorage.getItem('test.quiet.ended')

  it('is kept from the moment the ask for it leaves, and taken once', () => {
    expect(quiet.claim('ended')).toBe(true)
    expect(stored()).not.toBeNull()
    expect(quiet.takeEnded()).toBe(true)
    expect(quiet.takeEnded()).toBe(false)
  })

  it('is not kept by the other asks', () => {
    expect(quiet.claim('opened')).toBe(true)
    expect(quiet.takeEnded()).toBe(false)
    later()
    expect(quiet.claim('returned')).toBe(true)
    expect(quiet.takeEnded()).toBe(false)
  })

  it('is not kept by an ask the ten seconds between two refuse', () => {
    expect(quiet.claim('returned')).toBe(true)
    window.sessionStorage.removeItem('test.quiet.asked')
    vi.advanceTimersByTime(QUIET_WAIT_MS - 1)
    expect(quiet.claim('ended')).toBe(false)
    expect(stored()).toBeNull()
  })

  it.each(['signedIn', 'signedOut'] as const)('is dropped by %s', (by) => {
    quiet.claim('ended')
    if (by === 'signedIn') quiet.signedIn('sub:1')
    else quiet.signedOut()
    expect(quiet.takeEnded()).toBe(false)
  })

  it('outlives the answer that nobody is signed in', () => {
    quiet.claim('ended')
    quiet.refused()
    expect(quiet.takeEnded()).toBe(true)
  })

  it('is nothing where session storage is refused, and no ask is made', () => {
    for (const method of ['setItem', 'getItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    }
    expect(quiet.claim('ended')).toBe(false)
    expect(quiet.takeEnded()).toBe(false)
  })
})

describe('any address', () => {
  it.each(['//', '//?error=signin_required', '///', '/\\\\', '//evil.test/x?error=a', 'http://[', '/?%'])('is read without throwing, and stays on this site: %s', (address) => {
    const read = withoutMarker(address)
    expect(read.startsWith('//')).toBe(false)
    expect(() => quiet.keep(address)).not.toThrow()
  })
})

describe('coming back to the tab', () => {
  const act = vi.fn()
  let stop = () => {}
  beforeEach(() => {
    vi.useFakeTimers()
    act.mockClear()
    stop = whenReturned(act)
  })
  afterEach(() => stop())

  const back = () => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('acts once for both events of one return, after a moment', () => {
    back()
    vi.advanceTimersByTime(RETURN_SETTLE_MS - 1)
    expect(act).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(act).toHaveBeenCalledTimes(1)
  })

  it.each(['pointerdown', 'keydown'])('does not act when the person did something on the page meanwhile: %s', (type) => {
    back()
    document.body.dispatchEvent(new Event(type, { bubbles: true }))
    vi.advanceTimersByTime(RETURN_SETTLE_MS)
    expect(act).not.toHaveBeenCalled()

    back()
    vi.advanceTimersByTime(RETURN_SETTLE_MS)
    expect(act).toHaveBeenCalledTimes(1)
  })

  it('does not act for a tab hidden again, or once it stopped listening', () => {
    back()
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    vi.advanceTimersByTime(RETURN_SETTLE_MS)
    hidden.mockRestore()
    back()
    stop()
    vi.advanceTimersByTime(RETURN_SETTLE_MS)
    expect(act).not.toHaveBeenCalled()
  })
})
