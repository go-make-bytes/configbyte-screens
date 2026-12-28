// Opened without a session, or losing it, the admin app asks the authority once, without a
// page, whether the person is already signed in, and shows its sign-in page only when nobody
// is. The address that was opened is opened again after the sign-in. A sign-in asked for as
// recent is not part of this and stays as it is.
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import AdminFrame from './AdminFrame.vue'
import { get } from './lib/api'
import { QUIET_WAIT_MS, RETURN_SETTLE_MS } from './lib/quiet'
import { messageOfMarker } from './lib/signin'
import type { AdminOptions } from './options'
import { configbyteScreens } from './plugin'
import { adminRoutes } from './routes'
import { useAdminSession } from './stores/session'

const API = '/api/configbyte/v1'
const AUTHORIZE = 'https://auth.example.test/authorize?prompt=none'

const options: AdminOptions = {
  product: 'host.product',
  never: 'host.never',
  sections: { orders: { title: 'host.orders', configures: ['orders/setup:import'] } },
  carries: [],
  entries: [],
}
const words = { en: { host: { product: 'acme', never: 'Never.', orders: 'Orders' } } }

const identity = (subject = 'sub:1') => ({
  subject,
  name: 'Anna Example',
  loginMethod: 'webEid',
  loa: 'high',
  tenant: 'W-1',
  sections: { orders: ['orders/setup:import'] },
  presentation: { displayName: 'Kalns', locale: 'en' },
})

type Start = 'ok' | 'unanswered' | number

/** What the coordinator says now; a test changes it as it goes. */
let edge: { me: ReturnType<typeof identity> | null; start: Start; logout: number; meStatus: number; held?: Promise<unknown> }
let posts: { url: string; body: unknown }[] = []
const replace = vi.fn()
const assign = vi.fn()

function reply(status: number, body: unknown): Response {
  return { ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response
}

function stubCoordinator() {
  const gone = () => reply(edge.meStatus, { code: edge.meStatus === 403 ? 'err:configbyte:networkNotAllowed' : 'err:configbyte:noSession' })
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') posts.push({ url, body: JSON.parse((init.body as string) ?? 'null') })
      if (url === `${API}/login/start`) {
        if (edge.start === 'unanswered') throw new TypeError('Failed to fetch')

        return edge.start === 'ok' ? reply(200, { authorizeUrl: AUTHORIZE }) : reply(edge.start, {})
      }
      if (url === `${API}/logout`) return reply(edge.logout, {})
      if (url === `${API}/login/ways`) return reply(200, { ways: [{ key: 'webEid', flow: 'card', name: 'eID' }] })
      if (url === `${API}/me`) {
        await edge.held

        return edge.me ? reply(200, edge.me) : gone()
      }
      if (!edge.me) return gone()

      return url === `${API}/sections` ? reply(200, { sections: [{ section: 'orders' }] }) : reply(200, {})
    }),
  )
}

let drawn: VueWrapper[] = []

async function settle() {
  for (let pass = 0; pass < 8; pass += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** The app loaded at an address, as the browser would load it: the tab's storage stays. */
async function load(address = '/') {
  for (const wrapper of drawn.splice(0)) wrapper.unmount()
  vi.unstubAllGlobals()
  const router = createRouter({ history: createMemoryHistory(), routes: adminRoutes() })
  await router.push(address)
  await router.isReady()
  // As in a browser, the address is where the router went: "/" is sent on to the first screen.
  // With the origin in front, an address of slashes stays a path.
  window.history.replaceState(null, '', `${window.location.origin}${router.currentRoute.value.fullPath}`)
  vi.stubGlobal('location', { ...window.location, replace, assign })
  stubCoordinator()
  const pinia = createPinia()
  setActivePinia(pinia)
  const i18n = createI18n({ legacy: false, locale: 'en', fallbackLocale: 'en', messages: structuredClone(words) })
  const wrapper = mount(AdminFrame, {
    slots: { mark: '<svg data-mark />' },
    global: { plugins: [pinia, router, i18n, configbyteScreens(i18n, options)] },
  })
  drawn.push(wrapper)
  await settle()

  return { wrapper, router, session: useAdminSession(pinia) }
}

/** The quiet asks made. */
const asks = () => posts.filter((p) => p.url === `${API}/login/start` && (p.body as { quiet?: boolean }).quiet)
const signInShown = (wrapper: VueWrapper) => wrapper.find('[data-page="sign-in"]').exists()
const comeBack = async () => {
  window.dispatchEvent(new Event('focus'))
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise((resolve) => setTimeout(resolve, RETURN_SETTLE_MS + 20))
  await settle()
}
const later = () => vi.setSystemTime(Date.now() + QUIET_WAIT_MS)
/** A read of the host's own that finds the sign-in ended. */
const endSignIn = async () => {
  edge.me = null
  await get(`${API}/anything`).catch(() => {})
  await settle()
}

beforeEach(() => {
  window.sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  edge = { me: null, start: 'ok', logout: 200, meStatus: 401 }
  posts = []
  replace.mockClear()
  assign.mockClear()
})
afterEach(() => {
  for (const wrapper of drawn.splice(0)) wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('what a review found', () => {
  it('does not ask under a press that brought the window back', async () => {
    await load()
    const { wrapper } = await load()
    later()
    posts = []
    window.dispatchEvent(new Event('focus'))
    await wrapper.get('[data-way="webEid"]').trigger('pointerdown')
    await wrapper.get('[data-way="webEid"]').trigger('click')
    await new Promise((resolve) => setTimeout(resolve, RETURN_SETTLE_MS + 20))

    expect(posts.map((p) => p.body)).toEqual([{ method: 'webEid' }])
  })

  it.each(['//', '//?error=signin_required'])('draws the page at an address of slashes: %s', async (address) => {
    edge.start = 500
    const { wrapper } = await load(address)

    expect(signInShown(wrapper)).toBe(true)
  })
})

describe('opened without a session', () => {
  it('asks once, quietly, naming no way and no recent sign-in, and draws no sign-in page meanwhile', async () => {
    let release = () => {}
    edge.held = new Promise<void>((resolve) => (release = resolve))
    const { wrapper } = await load()
    expect(signInShown(wrapper)).toBe(false)

    release()
    await settle()

    expect(asks()).toEqual([{ url: `${API}/login/start`, body: { quiet: true } }])
    expect(replace).toHaveBeenCalledExactlyOnceWith(AUTHORIZE)
    expect(signInShown(wrapper)).toBe(false)
    await comeBack()
    expect(asks()).toHaveLength(1)
  })

  it('shows the sign-in page with no words about it when it comes back marked, and takes the marker out', async () => {
    const { wrapper, router } = await load('/?error=signin_required')
    vi.unstubAllGlobals()

    expect(signInShown(wrapper)).toBe(true)
    expect(wrapper.find('[data-said]').exists()).toBe(false)
    expect(window.location.search).toBe('')
    expect(router.currentRoute.value.query.error).toBeUndefined()
    expect(asks()).toHaveLength(0)
    expect(messageOfMarker('signin_required')).toBe('')
  })

  it.each(['unanswered', 429, 500] as const)('shows the sign-in page as ever when the start fails: %s', async (start) => {
    edge.start = start
    const { wrapper } = await load()

    expect(asks()).toHaveLength(1)
    expect(signInShown(wrapper)).toBe(true)
    expect(wrapper.find('[data-said]').exists()).toBe(false)
  })

  it('does not ask again on a reload, and asks on coming back after ten seconds, once', async () => {
    await load()
    later()
    edge.start = 500
    const { wrapper } = await load()
    expect(asks()).toHaveLength(1)
    expect(signInShown(wrapper)).toBe(true)

    await comeBack()
    await comeBack()
    expect(asks()).toHaveLength(2)
  })

  it('does not ask where the browser refuses session storage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    const { wrapper } = await load()
    await comeBack()

    expect(asks()).toHaveLength(0)
    expect(signInShown(wrapper)).toBe(true)
  })

  it.each(['cancelled', 'network', 'assurance'])('does not ask after the marker %s', async (marker) => {
    await load(`/?error=${marker}`)
    later()
    await comeBack()

    expect(asks()).toHaveLength(0)
  })

  it('does not ask where the app is closed to the network', async () => {
    edge.meStatus = 403
    await load()
    later()
    await comeBack()

    expect(asks()).toHaveLength(0)
  })

  it('does not ask in a tab that exists for a sign-in made now', async () => {
    await load('/deployment/sign-in-again')
    window.sessionStorage.setItem('configbyte.sign-in-tab', '1')
    later()
    await load()
    await comeBack()

    expect(asks()).toHaveLength(0)
  })
})

describe('the sign-in that ends, and signing out', () => {
  it('asks when the sign-in ends, keeping the address that is open', async () => {
    edge.me = identity()
    const { wrapper } = await load('/history')

    await endSignIn()

    expect(asks()).toHaveLength(1)
    expect(replace).toHaveBeenCalledOnce()
    expect(signInShown(wrapper)).toBe(false)
    expect(window.sessionStorage.getItem('configbyte.quiet.return')).toBe('/history')
  })

  it('says the sign-in ended, as before, when the quiet start fails', async () => {
    edge.me = identity()
    edge.start = 500
    const { wrapper } = await load()

    await endSignIn()

    expect(wrapper.get('[data-said]').attributes('data-said')).toBe('ended')
  })

  it('asks nothing by itself after signing out in this tab, however the sign-out went', async () => {
    for (const logout of [200, 500]) {
      window.sessionStorage.clear()
      posts = []
      edge = { me: identity(), start: 'ok', logout, meStatus: 401 }
      const { session } = await load()
      await session.logout()
      later()
      await endSignIn()
      await comeBack()
      later()
      await load()
      await comeBack()

      expect(asks(), `logout ${logout}`).toHaveLength(0)
    }
  })
})

describe('a sign-in that ended, said on the return from the quiet ask', () => {
  const said = (wrapper: VueWrapper) => wrapper.find('[data-said]')
  const kept = () => window.sessionStorage.getItem('configbyte.quiet.ended')
  /** Signed in, the sign-in ends, and the quiet ask leaves the page. */
  async function ends() {
    edge.me = identity()
    await load('/history')
    await endSignIn()
    expect(asks()).toHaveLength(1)
  }

  it('is said on the sign-in page the refused ask comes back to, once, and not after a reload', async () => {
    await ends()

    const back = await load('/?error=signin_required')
    expect(said(back.wrapper).exists()).toBe(true)
    expect(said(back.wrapper).attributes('data-said')).toBe('ended')
    expect(back.wrapper.text()).toContain('Your sign-in has ended. Sign in again.')
    expect(kept()).toBeNull()

    expect(said((await load('/')).wrapper).exists()).toBe(false)
  })

  it('is still said after the tab was left and come back to, which asks again', async () => {
    await ends()
    await load('/?error=signin_required')
    later()
    await comeBack()
    expect(asks()).toHaveLength(2)

    const again = await load('/?error=signin_required')
    expect(said(again.wrapper).attributes('data-said')).toBe('ended')
  })

  it('is not said after the same leaving and coming back where no sign-in had ended', async () => {
    await load()
    await load('/?error=signin_required')
    later()
    await comeBack()

    const again = await load('/?error=signin_required')
    expect(signInShown(again.wrapper)).toBe(true)
    expect(said(again.wrapper).exists()).toBe(false)
  })

  it('is not said at a first visit', async () => {
    await load()
    const { wrapper } = await load('/?error=signin_required')
    expect(signInShown(wrapper)).toBe(true)
    expect(said(wrapper).exists()).toBe(false)
  })

  it('is not said after signing out', async () => {
    edge.me = identity()
    const { session } = await load()
    await session.logout()
    edge.me = null
    const { wrapper } = await load('/?error=signin_required')
    expect(signInShown(wrapper)).toBe(true)
    expect(said(wrapper).exists()).toBe(false)
  })

  it('is not said, and the page is the one that was open, when the ask signs the person in', async () => {
    await ends()
    edge.me = identity()

    const back = await load('/')
    expect(back.router.currentRoute.value.path).toBe('/history')
    expect(back.session.message).toBe('')
    expect(kept()).toBeNull()
  })

  it('gives way to what another marker says, and is not said later', async () => {
    await ends()

    const back = await load('/?error=cancelled')
    expect(said(back.wrapper).attributes('data-said')).toBe('cancelled')
    expect(kept()).toBeNull()
    expect(said((await load('/')).wrapper).exists()).toBe(false)
  })

  it.each(['network', 'assurance'])('is dropped by the marker %s', async (marker) => {
    await ends()
    await load(`/?error=${marker}`)
    expect(kept()).toBeNull()
  })

  it('is said once from memory when the quiet start fails, with nothing left to say later', async () => {
    edge.me = identity()
    edge.start = 500
    const { wrapper } = await load()
    await endSignIn()

    expect(said(wrapper).attributes('data-said')).toBe('ended')
    expect(kept()).toBeNull()
    expect(said((await load('/')).wrapper).exists()).toBe(false)
  })

  it('is dropped by a sign-in the person chooses', async () => {
    edge.me = identity()
    const { session } = await load()
    window.sessionStorage.setItem('configbyte.quiet.ended', '1')
    await session.start({ key: 'webEid', flow: 'card', name: 'eID' })
    expect(kept()).toBeNull()
  })
})

describe('the address that was opened', () => {
  it('is opened again after a quiet sign-in, once', async () => {
    await load('/history?from=2#line')
    edge.me = identity()

    expect((await load('/')).router.currentRoute.value.fullPath).toBe('/history?from=2#line')
    expect((await load('/')).router.currentRoute.value.path).toBe('/export-import')
  })

  it('outlives a refused ask and a sign-in by hand', async () => {
    edge.start = 500
    await load('/history')
    const { wrapper } = await load('/?error=signin_required')
    edge.start = 'ok'
    await wrapper.get('[data-way="webEid"]').trigger('click')
    await settle()
    expect(assign).toHaveBeenCalledWith(AUTHORIZE)
    edge.me = identity()

    expect((await load('/')).router.currentRoute.value.path).toBe('/history')
  })

  it('holds no company’s id: a company’s page is kept as the list', async () => {
    await load('/deployment/companies/c1?tab=a')

    expect(window.sessionStorage.getItem('configbyte.quiet.return')).toBe('/deployment/companies')
  })

  it.each(['by hand', 'on coming back to the tab'])('is not replaced by where the router went from "/": %s', async (how) => {
    await load('/people/roles?from=link')
    const { wrapper } = await load('/?error=signin_required')
    if (how === 'by hand') await wrapper.get('[data-way="webEid"]').trigger('click')
    else {
      later()
      await comeBack()
    }
    await settle()
    edge.me = identity()

    expect((await load('/')).router.currentRoute.value.fullPath).toBe('/people/roles?from=link')
  })

  it.each(['/history', '/export-import'])('is replaced by an address the person opened after a refused ask: %s', async (opened) => {
    await load('/people/roles')
    await load('/?error=signin_required')
    const { wrapper } = await load(opened)
    await wrapper.get('[data-way="webEid"]').trigger('click')
    await settle()

    expect(window.sessionStorage.getItem('configbyte.quiet.return')).toBe(opened)
  })

  it('is not given to another person', async () => {
    edge.me = identity('sub:1')
    await load()
    await endSignIn()
    await load('/history')
    edge.me = identity('sub:2')

    expect((await load('/')).router.currentRoute.value.path).toBe('/export-import')
  })

  it('is not kept by a sign-in asked for as recent, which keeps its own', async () => {
    edge.me = identity()
    const { session } = await load('/history')
    window.sessionStorage.setItem('configbyte.quiet.return', '/history')

    await session.start({ key: 'webEid', flow: 'card', name: 'eID' }, true)

    expect(posts.at(-1)?.body).toEqual({ method: 'webEid', recent: true })
    expect(window.sessionStorage.getItem('configbyte.quiet.return')).toBeNull()
  })

  it.each(['//evil.test/x', '/\\evil.test', 'https://evil.test/', 'javascript:alert(1)', '/no/such/page', '/deployment/sign-in-again'])(
    'is not taken from a planted value: %s',
    async (planted) => {
      window.sessionStorage.setItem('configbyte.quiet.return', planted)
      edge.me = identity()
      const { router } = await load('/')

      expect(router.currentRoute.value.path).toBe('/export-import')
      expect(assign).not.toHaveBeenCalled()
      expect(replace).not.toHaveBeenCalled()
    },
  )
})
