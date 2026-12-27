// What a role's page and a user type's page draw on a second visit, what they take
// for unsaved, and what the browser is asked to do while something is.
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

import type { AdminOptions } from '../options'
import { configbyteScreens } from '../plugin'
import { adminRoutes } from '../routes'
import { usePeople } from '../stores/people'
import { useAdminSession } from '../stores/session'

const R = '/api/configbyte/v1/sections/members'
const T = `${R}/tenants/W-1`
const EDIT = 'stock/item:edit'
const entry = (id: string, permissions: string[], name = id) => ({ id, name, description: '', permissions, workspaceDefault: false, corporateLoginDefault: false })
const vocabulary = {
  services: [{ key: 'stock', displayName: 'Stock', permissions: [{ feature: 'item', act: 'edit', description: 'Change items', class: 'ordinary', plane: 'tenant' }] }],
}

let answers: Record<string, unknown> = {}
let writes: { url: string; body: unknown }[] = []
let mounted: VueWrapper | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function settle(w: VueWrapper) {
  for (let pass = 0; pass < 12; pass += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await w.vm.$nextTick()
  }
}

async function render(url: string, fields?: () => Promise<[]>) {
  writes = []
  answers = {
    [`GET ${T}/access`]: { members: [] },
    [`GET ${T}/roles`]: { roles: [entry('r1', []), entry('r2', [])] },
    [`GET ${T}/user-types`]: { userTypes: [entry('t1', []), entry('t2', [])] },
    [`GET ${R}/config`]: vocabulary,
    [`GET ${T}/chart/positions`]: { included: true, positions: [] },
    [`PUT ${T}/user-types/t1`]: {},
    [`PUT ${T}/roles/r1`]: {},
    [`PUT ${T}/roles/r1/permissions`]: {},
  }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (u: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method !== 'GET') writes.push({ url: u, body: JSON.parse(String(init?.body ?? 'null')) })
      const body = answers[`${method} ${u}`]

      return { ok: body !== undefined, status: body !== undefined ? 200 : 500, headers: new Headers(), json: async () => body ?? {} } as unknown as Response
    }),
  )
  const pinia = createPinia()
  setActivePinia(pinia)
  const session = useAdminSession()
  session.me = {
    subject: 'sub:A',
    name: 'Anna Admin',
    loginMethod: 'card',
    loa: 'high',
    tenant: 'W-1',
    sections: { stock: [EDIT] },
    presentation: { displayName: 'Yard', locale: 'en', personLocale: null, deploymentLocale: 'en' },
  }
  session.order = ['members']
  session.resolved = true
  const i18n = createI18n({ legacy: false, locale: 'en', fallbackLocale: 'en', messages: { en: {}, lv: {} } })
  const router = createRouter({ history: createMemoryHistory(), routes: adminRoutes() })
  await router.push(url)
  await router.isReady()
  const options = { product: 'host.product', never: 'host.never', sections: {}, carries: [], register: 'members', ...(fields ? { roles: { fields } } : {}) } as unknown as AdminOptions
  const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [pinia, i18n, router, configbyteScreens(i18n, options)] } })
  mounted = wrapper
  await settle(wrapper)

  return { wrapper, router }
}

const value = (w: VueWrapper, field: string) => w.get<HTMLInputElement>(field).element.value
const ticked = (w: VueWrapper) => w.get<HTMLInputElement>(`[data-box="${EDIT}"] input`).element.checked
const asked = (w: VueWrapper) => w.find('[data-ask="leave"]').exists()
/** Whether the browser would put its own question before the page is left by a reload or a closed tab. */
const browserAsks = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)

  return event.defaultPrevented
}

describe.each([
  ['user type', '/people/user-types/t1', '#type-name', 'user-types', 'userTypes', 't1', 'save-type'],
  ['role', '/people/roles/r1', '#role-name', 'roles', 'roles', 'r1', 'save-role'],
])('a %s’s page', (_kind, url, field, list, member, id, save) => {
  const changedElsewhere = () => (answers[`GET ${T}/${list}`] = { [member]: [entry(id, [EDIT], 'Changed by another')] })

  it('shows on a second visit what the register holds then, and asks nothing on leaving', { timeout: 30_000 }, async () => {
    const { wrapper, router } = await render(url)
    await router.push('/history')
    await settle(wrapper)
    changedElsewhere()
    await router.push(url)
    await settle(wrapper)
    expect(value(wrapper, field)).toBe('Changed by another')
    expect(ticked(wrapper)).toBe(true)
    await router.push('/history')
    await settle(wrapper)
    expect(asked(wrapper)).toBe(false)
    expect(router.currentRoute.value.path).toBe('/history')
    expect(writes).toEqual([])
  })

  it('asks nothing when only the register’s own entry changed meanwhile', async () => {
    const { wrapper, router } = await render(url)
    changedElsewhere()
    await usePeople().reread(['roles', 'user-types'])
    await settle(wrapper)
    expect(browserAsks()).toBe(false)
    await router.push('/people')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
  })

  it('asks nothing after a save whose list could not be read again, and asks after a further change', async () => {
    const { wrapper, router } = await render(url)
    await wrapper.get(field).setValue('Saved name')
    delete answers[`GET ${T}/${list}`]
    await wrapper.get(`[data-act="${save}"]`).trigger('click')
    await settle(wrapper)
    expect(writes.length).toBeGreaterThan(0)
    expect(browserAsks()).toBe(false)
    await wrapper.get(field).setValue(id)
    expect(browserAsks()).toBe(true)
    await wrapper.get(field).setValue('Saved name')
    await router.push('/people')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
  })

  it('has the browser ask before a reload or a closed tab only while something is unsaved', async () => {
    const added = vi.spyOn(window, 'addEventListener')
    const { wrapper, router } = await render(url)
    const listening = () => added.mock.calls.filter((c) => c[0] === 'beforeunload').length
    expect(listening()).toBe(0)
    await wrapper.get(field).setValue('Typed')
    expect(browserAsks()).toBe(true)
    await wrapper.get(field).setValue(id)
    expect(browserAsks()).toBe(false)
    await wrapper.get(field).setValue('Typed')
    await router.push('/people')
    await settle(wrapper)
    await wrapper.get('[data-ask="leave"]').findAll('button').find((b) => b.text() === 'Leave without saving')!.trigger('click')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
    expect(browserAsks()).toBe(false)
  })
})

describe('a role’s page opened a second time', () => {
  it('is read, not left at “Reading…”, where the host has fields of its own', async () => {
    const { wrapper, router } = await render('/people/roles/r1', async () => [])
    await router.push('/history')
    await settle(wrapper)
    await router.push('/people/roles/r1')
    await settle(wrapper)
    expect(value(wrapper, '#role-name')).toBe('r1')
  })
})

/** Hold every write back until the test lets it go; `fail` makes the held ones be refused. */
function holdWrites() {
  const through = globalThis.fetch
  let release: (ok: boolean) => void = () => {}
  const gate = new Promise<boolean>((resolve) => (release = resolve))
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') === 'GET') return through(u, init)
    if (await gate) return through(u, init)

    return { ok: false, status: 500, headers: new Headers(), json: async () => ({}) } as unknown as Response
  })

  return async (w: VueWrapper, ok = true) => {
    release(ok)
    await settle(w)
  }
}

describe.each([
  ['user type', 'user-types', 't1', 't2', '#type-name', 'save-type'],
  ['role', 'roles', 'r1', 'r2', '#role-name', 'save-role'],
])('a %s’s save that is still on its way', (_kind, list, one, other, field, save) => {
  const saving = async () => {
    const shown = await render(`/people/${list}/${one}`)
    const land = holdWrites()
    await shown.wrapper.get(field).setValue('Saved name')
    await shown.wrapper.get(`[data-act="${save}"]`).trigger('click')
    await settle(shown.wrapper)

    return { ...shown, land }
  }

  it('does what was asked for meanwhile once it lands', async () => {
    const { wrapper, router, land } = await saving()
    await router.push('/people')
    await settle(wrapper)
    expect(asked(wrapper)).toBe(true)
    await land(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
  })

  it('keeps the question when it fails', async () => {
    const { wrapper, router, land } = await saving()
    await router.push('/people')
    await settle(wrapper)
    await land(wrapper, false)
    expect(asked(wrapper)).toBe(true)
    expect(router.currentRoute.value.path).toBe(`/people/${list}/${one}`)
  })

  it('goes where was asked for, not to the page of the one just made', async () => {
    const { wrapper, router } = await render(`/people/${list}/new`)
    answers[`POST ${T}/${list}`] = { id: 'n1' }
    const land = holdWrites()
    await wrapper.get(field).setValue('Made now')
    await wrapper.get(`[data-act="${save}"]`).trigger('click')
    await router.push('/people')
    await settle(wrapper)
    expect(asked(wrapper)).toBe(true)
    await land(wrapper)
    expect(writes.length).toBe(1)
    expect(router.currentRoute.value.path).toBe('/people')
  })

  it('keeps the question when something typed since is still unsaved', async () => {
    const { wrapper, router, land } = await saving()
    await wrapper.get(field).setValue('Typed since')
    await router.push('/people')
    await settle(wrapper)
    await land(wrapper)
    expect(asked(wrapper)).toBe(true)
    expect(value(wrapper, field)).toBe('Typed since')
    expect(router.currentRoute.value.path).toBe(`/people/${list}/${one}`)
  })

  it('leaves the person where they are, the question gone, when the change is taken back by hand', async () => {
    const { wrapper, router } = await render(`/people/${list}/${one}`)
    const was = value(wrapper, field)
    await wrapper.get(field).setValue('Typed')
    await router.push('/people')
    await settle(wrapper)
    expect(asked(wrapper)).toBe(true)
    await wrapper.get(field).setValue(was)
    await settle(wrapper)
    expect(asked(wrapper)).toBe(false)
    expect(router.currentRoute.value.path).toBe(`/people/${list}/${one}`)
  })

  it('does not mark the one opened meanwhile as unsaved', async () => {
    const { wrapper, router, land } = await saving()
    await router.push(`/people/${list}/${other}`)
    await settle(wrapper)
    await wrapper.get('[data-ask="leave"]').findAll('button').find((b) => b.text() === 'Leave without saving')!.trigger('click')
    await settle(wrapper)
    await land(wrapper)
    expect(value(wrapper, field)).toBe(other)
    expect(browserAsks()).toBe(false)
    await router.push('/people')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
  })
})
