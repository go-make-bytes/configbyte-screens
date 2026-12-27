// A box that needs another: what ticking it does, how the needed box is held and
// says why, and how a role or user type saved without it is shown and mended.
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import type { AdminOptions } from '../options'
import { configbyteScreens } from '../plugin'
import { adminRoutes } from '../routes'
import { usePeople } from '../stores/people'
import { useAdminSession } from '../stores/session'
import PeopleAccessView from './PeopleAccessView.vue'

const R = '/api/configbyte/v1/sections/members'
const T = `${R}/tenants/W-1`

const box = (feature: string, act: string, en: string) => ({ feature, act, description: en, class: 'ordinary', plane: 'tenant' })
const vocabulary = {
  services: [
    {
      key: 'stock',
      displayName: 'Stock service',
      permissions: [
        box('item', 'list', 'List items'),
        box('item', 'view', 'See items'),
        box('item', 'edit', 'Change items'),
        box('item', 'move', 'Move items'),
        box('item', 'count', 'Count items'),
      ],
    },
    // Declared, and not held by this workspace.
    { key: 'billing', displayName: 'Billing service', permissions: [box('bill', 'view', 'See bills')] },
  ],
}
const LIST = 'stock/item:list'
const VIEW = 'stock/item:view'
const EDIT = 'stock/item:edit'
const MOVE = 'stock/item:move'
const COUNT = 'stock/item:count'

/** Changing and moving need seeing, seeing needs the list, counting needs a box this workspace does not have. */
const needs = { [EDIT]: VIEW, [MOVE]: VIEW, [VIEW]: LIST, [COUNT]: 'billing/bill:view' }

const entry = (id: string, permissions: string[]) => ({ id, name: id, description: '', permissions, workspaceDefault: false, corporateLoginDefault: false })

let calls: { method: string; url: string; body: unknown }[] = []
let answers: Record<string, unknown> = {}

function stub(held: string[]) {
  calls = []
  answers = {
    [`GET ${T}/access`]: { members: [] },
    [`GET ${T}/roles`]: { roles: [entry('r1', held)] },
    [`GET ${T}/user-types`]: { userTypes: [entry('t1', held)] },
    [`GET ${R}/config`]: vocabulary,
    [`GET ${T}/chart/positions`]: { included: true, positions: [] },
    [`PUT ${T}/roles/r1/permissions`]: {},
    [`PUT ${T}/roles/r1`]: {},
    [`PUT ${T}/user-types/t1`]: {},
  }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
      const body = answers[`${method} ${url}`]

      return { ok: body !== undefined, status: body !== undefined ? 200 : 404, headers: new Headers(), json: async () => body ?? {} } as unknown as Response
    }),
  )
}

let mounted: VueWrapper | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
  vi.unstubAllGlobals()
})

async function settle(wrapper: VueWrapper) {
  for (let pass = 0; pass < 10; pass += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
  }
}

async function render(url: string, input: { held?: string[]; without?: boolean; locale?: string; needs?: Record<string, string>; extra?: Partial<AdminOptions> } = {}) {
  stub(input.held ?? [])
  const pinia = createPinia()
  setActivePinia(pinia)
  const session = useAdminSession()
  session.me = {
    subject: 'sub:A',
    name: 'Anna Admin',
    loginMethod: 'an ID card',
    loa: 'high',
    tenant: 'W-1',
    sections: { stock: [LIST, VIEW, EDIT, MOVE, COUNT] },
    presentation: { displayName: 'Yard', locale: 'en', personLocale: null, deploymentLocale: 'en' },
  }
  session.order = ['members']
  session.resolved = true
  const i18n = createI18n({ legacy: false, locale: input.locale ?? 'en', fallbackLocale: 'en', messages: { en: {}, lv: {} } })
  const router = createRouter({ history: createMemoryHistory(), routes: adminRoutes() })
  await router.push(url)
  await router.isReady()
  const options: AdminOptions = {
    product: 'host.product',
    never: 'host.never',
    sections: {},
    carries: [],
    register: 'members',
    ...(input.without ? {} : { roles: { needs: input.needs ?? needs } }),
    ...input.extra,
  }
  const wrapper = mount(PeopleAccessView, { attachTo: document.body, global: { plugins: [pinia, i18n, router, configbyteScreens(i18n, options)] } })
  mounted = wrapper
  await settle(wrapper)

  return { wrapper, router }
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const input = (w: VueWrapper, name: string) => w.get(`[data-box="${name}"]`).get<HTMLInputElement>('input[type="checkbox"]')
const state = (w: VueWrapper, name: string) => {
  const el = input(w, name).element

  const held = el.disabled || el.getAttribute('aria-disabled') === 'true'

  return el.checked ? (held ? 'held' : 'ticked') : held ? 'barred' : 'off'
}
const states = (w: VueWrapper) => [LIST, VIEW, EDIT, MOVE, COUNT].map((n) => state(w, n))
const why = (w: VueWrapper, name: string) => {
  const line = w.get(`[data-box="${name}"]`).find('[data-need-why]')

  return line.exists() ? norm(line.text()) : ''
}
const tick = async (w: VueWrapper, name: string, on = true) => {
  await input(w, name).setValue(on)
  await settle(w)
}
const press = async (w: VueWrapper, act: string) => {
  await w.get(`[data-act="${act}"]`).trigger('click')
  await settle(w)
}
const writes = () => calls.filter((c) => c.method !== 'GET')

describe.each([
  ['role', '/people/roles/r1', 'save-role', `${T}/roles/r1/permissions`, `GET ${T}/roles`, 'roles', 'r1'],
  ['user type', '/people/user-types/t1', 'save-type', `${T}/user-types/t1`, `GET ${T}/user-types`, 'userTypes', 't1'],
])('a box that needs another, on a %s', (_kind, url, save, address, list, member, id) => {
  const sent = () => (writes().find((c) => c.url === address)?.body as { permissions: string[] } | undefined)?.permissions
  /** What the list answers once the save is in. */
  const keeps = (permissions: string[]) => (answers[list] = { [member]: [entry(id, permissions)] })

  it('ticking a box ticks what it needs, all the way down, holds it and says which box needs it', async () => {
    const { wrapper } = await render(url)
    await tick(wrapper, EDIT)
    expect(states(wrapper)).toEqual(['held', 'held', 'ticked', 'off', 'off'])
    expect(why(wrapper, VIEW)).toBe('Stays ticked, needed by: Change items')
    expect(why(wrapper, LIST)).toBe('Stays ticked, needed by: See items')
    expect(why(wrapper, EDIT)).toBe('')
    keeps([EDIT, LIST, VIEW])
    await press(wrapper, save)
    expect(sent()).toEqual([EDIT, LIST, VIEW])
    expect(states(wrapper)).toEqual(['held', 'held', 'ticked', 'off', 'off'])
  })

  it('unticking the last box that needs one frees it and leaves it ticked', async () => {
    const { wrapper } = await render(url)
    await tick(wrapper, EDIT)
    await tick(wrapper, MOVE)
    expect(why(wrapper, VIEW)).toBe('Stays ticked, needed by: Change items, Move items')
    await tick(wrapper, EDIT, false)
    expect(states(wrapper)).toEqual(['held', 'held', 'off', 'ticked', 'off'])
    expect(why(wrapper, VIEW)).toBe('Stays ticked, needed by: Move items')
    await tick(wrapper, MOVE, false)
    expect(states(wrapper)).toEqual(['held', 'ticked', 'off', 'off', 'off'])
    expect(why(wrapper, VIEW)).toBe('')
    await tick(wrapper, VIEW, false)
    expect(states(wrapper)).toEqual(['ticked', 'off', 'off', 'off', 'off'])
  })

  it('shows what one saved without the needed box is missing, changes nothing by opening it, and mends it on the next save', async () => {
    const { wrapper, router } = await render(url, { held: [EDIT] })
    expect(states(wrapper)).toEqual(['off', 'off', 'ticked', 'off', 'off'])
    expect(why(wrapper, VIEW)).toBe('Not ticked, but needed by: Change items. Saving ticks it.')
    expect(why(wrapper, LIST)).toBe('Not ticked, but needed by: See items. Saving ticks it.')
    expect(wrapper.find('[data-note="unsaved"]').exists()).toBe(false)
    expect(writes()).toEqual([])
    expect(wrapper.get(`[data-act="${save}"]`).attributes('disabled')).toBeUndefined()
    keeps([EDIT, LIST, VIEW])
    await press(wrapper, save)
    expect(sent()).toEqual([EDIT, LIST, VIEW])
    expect(states(wrapper)).toEqual(['held', 'held', 'ticked', 'off', 'off'])
    expect(wrapper.find('[data-note="unsaved"]').exists()).toBe(false)
    // Nothing is left to lose.
    await router.push('/people')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
  })

  it('asks nothing on leaving one that is only shown as missing a box', async () => {
    const { wrapper, router } = await render(url, { held: [EDIT] })
    await router.push('/people')
    await settle(wrapper)
    expect(router.currentRoute.value.path).toBe('/people')
    expect(writes()).toEqual([])
  })

  it('leaves out a need whose box this workspace does not have, with what that box would need in turn', async () => {
    const { wrapper } = await render(url, { needs: { ...needs, 'billing/bill:view': LIST } })
    expect(wrapper.find('[data-box="billing/bill:view"]').exists()).toBe(false)
    await tick(wrapper, COUNT)
    expect(states(wrapper)).toEqual(['off', 'off', 'off', 'off', 'ticked'])
    expect(wrapper.find('[data-need-why]').exists()).toBe(false)
    keeps([COUNT])
    await press(wrapper, save)
    expect(sent()).toEqual([COUNT])
  })

  it('never holds a box for needing itself', async () => {
    const { wrapper } = await render(url, { needs: { [VIEW]: VIEW } })
    await tick(wrapper, VIEW)
    expect(state(wrapper, VIEW)).toBe('ticked')
  })

  it('changes nothing when the host hands no needs', async () => {
    const { wrapper } = await render(url, { without: true, held: [MOVE] })
    await tick(wrapper, EDIT)
    expect(states(wrapper)).toEqual(['off', 'off', 'ticked', 'ticked', 'off'])
    expect(wrapper.find('[data-need-why]').exists()).toBe(false)
    await press(wrapper, save)
    expect(sent()).toEqual([EDIT, MOVE])
  })

  it('says it in Latvian', async () => {
    const { wrapper } = await render(url, { locale: 'lv', held: [MOVE] })
    expect(why(wrapper, VIEW)).toBe('Nav atzīmēta, bet to prasa: Move items. Saglabājot tiks atzīmēta.')
    await tick(wrapper, EDIT)
    expect(why(wrapper, VIEW)).toBe('Paliek atzīmēta, jo to prasa: Change items, Move items')
  })
})

describe('a role that lacks only a needed box', () => {
  it('cannot be saved by opening it where no needs are handed in', async () => {
    const { wrapper } = await render('/people/roles/r1', { held: [EDIT], without: true })
    expect(wrapper.get('[data-act="save-role"]').attributes('disabled')).toBeDefined()
  })
})

/** The assistants' tools, one of which needs only the box that changes items: that box alone is marked. */
const tools: Partial<AdminOptions> = {
  assistants: true,
  assistantTools: () => ({ groups: [{ key: 'g', title: 'G' }], tools: [{ key: 'change', group: 'g', reads: false, name: 'Change', does: 'Changes', all: [EDIT], own: [EDIT] }] }),
}

describe('a role’s page with only the marked boxes shown', () => {
  const drawn = (w: VueWrapper) => w.findAll('[data-box]').map((e) => e.attributes('data-box'))
  const onlyMarked = async (w: VueWrapper) => {
    await w.get('[data-switch="only-marked"]').setValue(true)
    await settle(w)
  }
  const sent = () => (writes().find((c) => c.url === `${T}/roles/r1/permissions`)?.body as { permissions: string[] }).permissions

  it('draws a box another needs, with the reason, and sends nothing it did not draw', async () => {
    const { wrapper } = await render('/people/roles/r1', { extra: tools })
    await onlyMarked(wrapper)
    expect(drawn(wrapper)).toEqual([EDIT])
    await tick(wrapper, EDIT)
    expect(drawn(wrapper)).toEqual([LIST, VIEW, EDIT])
    expect(why(wrapper, VIEW)).toBe('Stays ticked, needed by: Change items')
    await press(wrapper, 'save-role')
    expect(sent()).toEqual([EDIT, LIST, VIEW])
  })

  it('draws a box a save would add, before the save', async () => {
    const { wrapper } = await render('/people/roles/r1', { held: [EDIT], extra: tools })
    await onlyMarked(wrapper)
    expect(drawn(wrapper)).toEqual([LIST, VIEW, EDIT])
    expect(why(wrapper, VIEW)).toBe('Not ticked, but needed by: Change items. Saving ticks it.')
  })

  it('goes on drawing a box a tick brought once nothing needs it, while it is ticked and not saved', async () => {
    const { wrapper } = await render('/people/roles/r1', { extra: tools })
    await onlyMarked(wrapper)
    await tick(wrapper, EDIT)
    await tick(wrapper, EDIT, false)
    expect(drawn(wrapper)).toEqual([LIST, VIEW, EDIT])
    expect(state(wrapper, VIEW)).toBe('ticked')
  })

  it('draws a ticked box that a drawn row names as needing it', async () => {
    const { wrapper } = await render('/people/roles/r1', { held: [LIST, VIEW], extra: tools })
    await onlyMarked(wrapper)
    expect(why(wrapper, LIST)).toBe('Stays ticked, needed by: See items')
    expect(drawn(wrapper)).toEqual([LIST, VIEW, EDIT])
  })
})

describe.each([
  ['role', '/people/roles/r1'],
  ['user type', '/people/user-types/t1'],
])('a held box on a %s', (_kind, url) => {
  it('can take the focus, is described by its reason, and a press leaves it ticked', async () => {
    const { wrapper } = await render(url)
    await tick(wrapper, EDIT)
    const view = input(wrapper, VIEW)
    expect(view.element.disabled).toBe(false)
    expect(view.attributes('aria-disabled')).toBe('true')
    expect(wrapper.get(`[id="${view.attributes('aria-describedby')}"]`).text()).toBe('Stays ticked, needed by: Change items')
    view.element.focus()
    expect(document.activeElement).toBe(view.element)
    await view.trigger('click')
    await settle(wrapper)
    expect(state(wrapper, VIEW)).toBe('held')
    expect(input(wrapper, EDIT).attributes('aria-disabled')).toBeUndefined()
    expect(input(wrapper, EDIT).attributes('aria-describedby')).toBeUndefined()
  })
})

describe('a jump to a held box', () => {
  it('gives it the focus', async () => {
    const { wrapper, router } = await render('/people/roles', { held: [EDIT, VIEW, LIST] })
    usePeople().jumpBox = VIEW
    await router.push('/people/roles/r1')
    await settle(wrapper)
    expect(state(wrapper, VIEW)).toBe('held')
    expect(document.activeElement).toBe(input(wrapper, VIEW).element)
  })
})

describe.each([
  ['two', { [EDIT]: VIEW, [VIEW]: EDIT }, [VIEW, EDIT]],
  ['three', { [EDIT]: VIEW, [VIEW]: MOVE, [MOVE]: EDIT }, [VIEW, EDIT, MOVE]],
])('%s boxes that need one another', (_count, circle, boxes) => {
  it('hold none of them for good, and each can be unticked', async () => {
    const { wrapper } = await render('/people/roles/r1', { needs: circle })
    await tick(wrapper, EDIT)
    expect(boxes.map((b) => state(wrapper, b))).toEqual(boxes.map(() => 'ticked'))
    for (const b of boxes) await tick(wrapper, b, false)
    expect(boxes.map((b) => state(wrapper, b))).toEqual(boxes.map(() => 'off'))
    expect(wrapper.find('[data-need-why]').exists()).toBe(false)
  })

  it('still say which is missing where one was saved without', async () => {
    const { wrapper } = await render('/people/roles/r1', { needs: circle, held: [EDIT] })
    expect(why(wrapper, VIEW)).toBe('Not ticked, but needed by: Change items. Saving ticks it.')
  })
})

describe('a circle of needs another box leans on', () => {
  it('is held by that box, which nothing in the circle needs', async () => {
    const { wrapper } = await render('/people/roles/r1', { needs: { [EDIT]: VIEW, [VIEW]: LIST, [LIST]: VIEW } })
    await tick(wrapper, EDIT)
    expect(state(wrapper, VIEW)).toBe('held')
    expect(why(wrapper, VIEW)).toBe('Stays ticked, needed by: Change items')
  })
})
