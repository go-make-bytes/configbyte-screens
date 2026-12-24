// What a role's page and the page of the tools show of an assistant's tools, with
// a host that lists invented ones, against a stand-in coordinator.
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import type { AdminOptions, AssistantToolsOptions } from '../options'
import { configbyteScreens } from '../plugin'
import { adminRoutes } from '../routes'
import { usePeople } from '../stores/people'
import { useAdminSession } from '../stores/session'
import PeopleAccessView from './PeopleAccessView.vue'

const R = '/api/configbyte/v1/sections/members'
const T = `${R}/tenants/W-1`
const KEY = 'svc:assistant-01J00000000000000000000A1'

const box = (feature: string, act: string, en: string, lv: string, cls = 'ordinary') => ({ feature, act, description: en, class: cls, plane: 'object', labels: { lv } })
const vocabulary = {
  services: [
    {
      key: 'stock',
      displayName: 'Stock service',
      permissions: [
        box('item', 'view', 'See items; hidden ones need their own box', 'Redzēt preces'),
        box('item', 'add', 'Add items', 'Pievienot preces'),
        box('item', 'move', 'Move items', 'Pārvietot preces'),
        box('note', 'add', 'Add a note', 'Pievienot piezīmi'),
        box('item', 'viewField', 'See a restricted item field', 'Redzēt ierobežotu lauku', 'perField'),
      ],
    },
    { key: 'bay', displayName: 'Bay service', permissions: [box('door', 'open', 'Open a door', 'Atvērt durvis')] },
    // Declared, and not held by this workspace.
    { key: 'billing', displayName: 'Billing service', permissions: [box('bill', 'view', 'See bills', 'Redzēt rēķinus')] },
  ],
}

const invented = (lang: string): AssistantToolsOptions => {
  const say = (en: string, lv: string) => (lang === 'lv' ? lv : en)
  const moving = { group: 'goods', reads: false, all: ['stock/item:move', 'stock/item:view'], own: ['stock/item:move'], short: say('Moving', 'Pārvietošana') }

  return {
    groups: [
      { key: 'goods', title: say('Goods', 'Preces') },
      { key: 'bay', title: say('Bay', 'Rampa') },
      { key: 'money', title: say('Money', 'Nauda') },
      { key: 'help', title: say('Help', 'Palīdzība') },
    ],
    tools: [
      { key: 'look', group: 'goods', reads: true, name: say('Look at items', 'Apskatīt preces'), does: say('Lists the items.', 'Uzskaita preces.'), all: ['stock/item:view'], own: ['stock/item:view'] },
      { key: 'move', name: say('Move an item', 'Pārvietot preci'), does: '', ...moving },
      { key: 'shift', name: say('Shift a pallet', 'Pārbīdīt paleti'), does: '', ...moving },
      // Three boxes, one of them the tool's own act.
      {
        key: 'swap',
        group: 'goods',
        reads: false,
        name: say('Swap two items', 'Samainīt preces'),
        does: '',
        all: ['stock/item:add', 'stock/item:move', 'stock/item:view'],
        own: ['stock/item:add'],
        short: say('Swapping', 'Samainīšana'),
      },
      // One box needed whole, and two that one use of it needs besides.
      {
        key: 'receive',
        group: 'goods',
        reads: false,
        name: say('Receive an item', 'Pieņemt preci'),
        does: '',
        all: ['stock/item:view'],
        parts: [
          { box: 'stock/item:add', for: say('for a new item', 'jaunai precei') },
          { box: 'stock/item:move', for: say('for a moved item', 'pārvietotai precei') },
        ],
      },
      // Parts only.
      {
        key: 'tidy',
        group: 'goods',
        reads: false,
        name: say('Tidy up', 'Sakārtot'),
        does: '',
        parts: [
          { box: 'stock/item:add', for: say('for a new one', 'jaunai') },
          { box: 'bay/door:open', for: say('for the ramp', 'rampai') },
        ],
      },
      {
        key: 'half',
        group: 'goods',
        reads: true,
        name: 'Half a count',
        does: '',
        parts: [
          { box: 'stock/item:view', for: 'for a count' },
          { box: 'billing/bill:view', for: 'for a priced one' },
        ],
      },
      { key: 'send', group: 'bay', reads: false, name: say('Send a lorry', 'Nosūtīt auto'), does: '', all: ['bay/door:open', 'stock/item:view'], own: ['bay/door:open'], short: say('Sending', 'Sūtīšana') },
      { key: 'bill', group: 'money', reads: true, name: 'Read a bill', does: '', all: ['billing/bill:view'] },
      { key: 'help', group: 'help', reads: true, name: say('Read the help', 'Lasīt palīdzību'), does: '' },
    ],
  }
}

const role = (id: string, name: string, permissions: string[], seed?: string) => ({ id, name, description: '', permissions, ...(seed ? { seed } : {}) })
const roles = () => [
  role('r-asst', 'Starter', ['stock/item:view'], 'assistant'),
  role('r-full', 'Full', ['stock/item:view', 'stock/item:add', 'stock/item:move', 'bay/door:open']),
  role('r-some', 'Some', ['stock/item:add']),
  role('r-door', 'Doorman', ['bay/door:open', 'stock/note:add']),
  role('r-none', 'Empty', []),
]

const member = (id: string, displayName: string, over: Record<string, unknown> = {}) => ({
  id,
  subjectKey: `sub:${id}`,
  displayName,
  kind: 'person',
  status: 'active',
  administrator: false,
  arrival: false,
  tenantRoles: [],
  userType: null,
  chartUserType: null,
  lastSignedInOn: null,
  note: '',
  ...over,
})

let calls: { method: string; url: string; body: unknown }[] = []
let answers: Record<string, unknown> = {}

function stub(assistants: boolean) {
  calls = []
  answers = {
    [`GET ${T}/access`]: {
      members: [
        member('m-ada', 'Ada Quill', { administrator: true }),
        ...(assistants ? [member('a1', 'Helper', { subjectKey: KEY, kind: 'service', tenantRoles: [{ id: 'r-asst', name: 'Starter' }] })] : []),
      ],
    },
    [`GET ${T}/roles`]: { roles: roles() },
    [`GET ${T}/user-types`]: { userTypes: [] },
    [`GET ${R}/config`]: vocabulary,
    [`GET ${T}/assistants?whole=true`]: {
      items: assistants
        ? [{ id: 'a1', subjectKey: KEY, name: 'Helper', status: 'active', person: { id: 'm-ada', subjectKey: 'sub:m-ada', displayName: 'Ada Quill' }, addedAt: '2026-01-02T09:00:00Z', removedAt: null }]
        : [],
    },
    [`GET /api/configbyte/v1/assistants/${encodeURIComponent(KEY)}/connections`]: { connections: [] },
    [`PUT ${T}/roles/r-door/permissions`]: {},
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
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function settle(wrapper: VueWrapper) {
  for (let pass = 0; pass < 10; pass += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
  }
}

async function render(url: string, input: { list?: boolean; assistantsOn?: boolean; none?: boolean; tools?: AssistantToolsOptions } = {}) {
  stub(!input.none)
  const pinia = createPinia()
  setActivePinia(pinia)
  const session = useAdminSession()
  session.me = {
    subject: 'sub:m-ada',
    name: 'Ada Quill',
    loginMethod: 'an ID card',
    loa: 'high',
    tenant: 'W-1',
    sections: { stock: ['stock/item:view', 'stock/item:add', 'stock/item:move', 'stock/note:add'], bay: ['bay/door:open'], members: ['membership:admin'] },
    presentation: { displayName: 'Yard', locale: 'en', personLocale: null, deploymentLocale: 'en' },
  }
  session.order = ['members']
  session.resolved = true
  const i18n = createI18n({ legacy: false, locale: 'en', fallbackLocale: 'en', messages: { en: { host: { fields: 'Restricted' } }, lv: { host: { fields: 'Ierobežotie' } } } })
  const router = createRouter({ history: createMemoryHistory(), routes: adminRoutes() })
  await router.push(url)
  await router.isReady()
  const options: AdminOptions = {
    product: 'host.product',
    never: 'host.never',
    sections: {},
    carries: [],
    register: 'members',
    assistants: input.assistantsOn ?? true,
    ...(input.list === false ? {} : { assistantTools: () => input.tools ?? invented(i18n.global.locale.value) }),
    roles: { fields: async () => [{ permission: 'stock/item:viewField@price.1', name: 'Price', group: 'host.fields' }] },
  }
  const wrapper = mount(PeopleAccessView, { attachTo: document.body, global: { plugins: [pinia, i18n, router, configbyteScreens(i18n, options)] } })
  mounted = wrapper
  await settle(wrapper)

  return { wrapper, router, i18n }
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const row = (w: VueWrapper, name: string) => w.get(`[data-box="${name}"]`)
const checkbox = (w: VueWrapper, name: string) => row(w, name).get<HTMLInputElement>('input[type="checkbox"]')
const lacks = (w: VueWrapper) => w.findAll('[data-lack]').map((p) => norm(p.text()))
const under = (w: VueWrapper, name: string, key: string) => row(w, name).get(`[data-tool="${key}"]`)
const needs = (w: VueWrapper, name: string, key: string) => under(w, name, key).findAll('[data-need]').map((n) => norm(n.text()))
const openList = async (w: VueWrapper, name: string) => {
  await row(w, name).get('[data-act="box-tools"]').trigger('click')
}
const toolRows = (w: VueWrapper) => w.findAll('[data-page="assistant-tools"] li[data-tool]').map((r) => r.attributes('data-tool'))
const toolRow = (w: VueWrapper, key: string) => w.get(`[data-page="assistant-tools"] li[data-tool="${key}"]`)
const rolesNamed = (w: VueWrapper, key: string, line: string) => toolRow(w, key).findAll(`[data-roles="${line}"] a`).map((a) => a.text())
const ticks = (w: VueWrapper) => w.findAll<HTMLInputElement>('[data-box] input[type="checkbox"]').map((i) => i.element.checked)

const asked = (w: VueWrapper) => w.find('[data-ask="leave"]')
const answer = async (w: VueWrapper, words: string) => {
  await asked(w)
    .findAll('button')
    .find((b) => norm(b.text()) === words)!
    .trigger('click')
  await settle(w)
}

describe('leaving a role with ticks not saved', () => {
  const ticked = async () => {
    const s = await render('/people/roles/r-none')
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)

    return s
  }
  const stays = (s: Awaited<ReturnType<typeof render>>) => {
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-none')
    expect(checkbox(s.wrapper, 'stock/item:view').element.checked).toBe(true)
  }

  it('the link to the tools asks first; staying keeps every tick', async () => {
    const s = await ticked()
    await s.wrapper.get('[data-block="tool-marks"] [data-act="assistant-tools"]').trigger('click')
    await settle(s.wrapper)
    expect(norm(asked(s.wrapper).text())).toContain('The changes to this role are not saved. Leave?')
    stays(s)
    await answer(s.wrapper, 'Stay')
    expect(asked(s.wrapper).exists()).toBe(false)
    stays(s)
  })

  it('another role asks first; leaving drops the ticks', async () => {
    const s = await ticked()
    await s.router.push('/people/roles/r-some')
    await settle(s.wrapper)
    stays(s)
    await answer(s.wrapper, 'Leave without saving')
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-some')
    expect(asked(s.wrapper).exists()).toBe(false)
    await s.router.push('/people/roles/r-none')
    await settle(s.wrapper)
    expect(checkbox(s.wrapper, 'stock/item:view').element.checked).toBe(false)
  })

  it('a tab asks first', async () => {
    const s = await ticked()
    await s.wrapper.findAll('[role="tab"]').find((t) => norm(t.text()).startsWith('Users'))!.trigger('click')
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(true)
    stays(s)
    await answer(s.wrapper, 'Leave without saving')
    expect(s.router.currentRoute.value.path).toBe('/people')
  })

  it('nothing is asked with nothing changed, after Cancel or after Save', async () => {
    const s = await render('/people/roles/r-none')
    await s.router.push('/people/roles/r-door')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-door')
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    await s.wrapper.get('[data-act="cancel-role"]').trigger('click')
    await s.router.push('/people/roles/r-none')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-none')
  })

  it('nothing is asked after a save', async () => {
    const s = await render('/people/roles/r-door')
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    // The stand-in answers the roles as they were, so the saved tick is put into what it answers next.
    const saved = roles().map((r) => (r.id === 'r-door' ? { ...r, permissions: [...r.permissions, 'stock/item:view'] } : r))
    answers[`GET ${T}/roles`] = { roles: saved }
    await s.wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(s.wrapper)
    await s.router.push('/people/roles/r-none')
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(false)
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-none')
  })

  it('nothing is asked of a role just deleted, also while the list still has it', async () => {
    const s = await ticked()
    answers[`DELETE ${T}/roles/r-none`] = {}
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(false)
    expect(s.router.currentRoute.value.path).toBe('/people/roles')
  })
})

describe('a box asked for from another page', () => {
  it('is forgotten when a new visit opens', async () => {
    await render('/people/roles/r-none')
    const people = usePeople()
    people.jumpBox = 'stock/item:view'
    await people.open({ section: 'members', tenant: 'W-2' })
    expect(people.jumpBox).toBe('')
  })
})

describe('screens without a list of tools', () => {
  it('a host that lists no tools sees no mark, no switch and no link, and the tools’ address opens the assistants', async () => {
    const s = await render('/people/roles/r-full', { list: false })
    expect(s.wrapper.find('[data-block="tool-marks"]').exists()).toBe(false)
    expect(s.wrapper.findAll('[data-tool-mark], [data-act="box-tools"], [data-mark-count], [data-lack]')).toHaveLength(0)
    await s.router.push('/people/assistants/a1')
    await settle(s.wrapper)
    expect(s.wrapper.findAll('[data-act="assistant-tools"], [data-role-link]')).toHaveLength(0)
    await s.router.push('/people/assistants/tools')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/assistants')
    expect(s.wrapper.find('[data-page="assistant-tools"]').exists()).toBe(false)
  })

  it('a deployment without assistants sees no mark on a role, and the tools’ address shows the people', async () => {
    const s = await render('/people/roles/r-full', { assistantsOn: false })
    expect(s.wrapper.findAll('[data-block="tool-marks"], [data-tool-mark]')).toHaveLength(0)
    await s.router.push('/people/assistants/tools')
    await settle(s.wrapper)
    expect(s.wrapper.find('[data-page="assistant-tools"]').exists()).toBe(false)
    expect(s.wrapper.find('ul[aria-label="People"]').exists()).toBe(true)
  })
})

describe('a role’s page with the assistant’s tools', () => {
  it('a workspace lacking a box sees none of the tools needing it, the offered half of a partial one, and no empty group', async () => {
    const s = await render('/people/assistants/tools')
    expect(toolRows(s.wrapper)).toEqual(['look', 'move', 'shift', 'swap', 'receive', 'tidy', 'half', 'send', 'help'])
    expect(s.wrapper.findAll('[data-group]').map((g) => g.attributes('data-group'))).toEqual(['goods', 'bay', 'help'])
    expect(toolRow(s.wrapper, 'half').findAll('[data-perm]').map((b) => b.attributes('data-perm'))).toEqual(['stock/item:view'])
  })

  it('each box a tool needs carries the mark and the i, its group counts them, and the others carry neither', async () => {
    const s = await render('/people/roles/r-asst')
    expect(norm(s.wrapper.get('[data-block="tool-marks"] p').text())).toContain('✦ marks the boxes the assistant’s tools need.')
    expect(norm(row(s.wrapper, 'stock/item:view').get('[data-tool-mark]').text())).toBe('Needed by the assistant’s tools')
    const ask = row(s.wrapper, 'stock/item:view').get('[data-act="box-tools"]')
    expect(ask.attributes('aria-label')).toBe('Which tools need it: See items; hidden ones need their own box')
    expect(ask.attributes('aria-expanded')).toBe('false')
    expect(s.wrapper.findAll('[data-mark-count] .sr-only').map((x) => norm(x.text()))).toEqual([
      'needed by the assistant’s tools: 1 of 3 ticked',
      'needed by the assistant’s tools: 0 of 1 ticked',
    ])
    expect(row(s.wrapper, 'stock/note:add').findAll('[data-tool-mark], [data-act="box-tools"]')).toHaveLength(0)
  })

  it('the i opens a list under its heading, and a tool needing that box alone names no other', async () => {
    const s = await render('/people/roles/r-asst')
    await openList(s.wrapper, 'stock/item:view')
    const ask = row(s.wrapper, 'stock/item:view').get('[data-act="box-tools"]')
    expect(ask.attributes('aria-expanded')).toBe('true')
    const list = s.wrapper.get(`#${ask.attributes('aria-controls')}`)
    expect(norm(list.get(`#${list.get('ul').attributes('aria-labelledby')}`).text())).toBe('An assistant with this role needs it for these tools:')
    expect(needs(s.wrapper, 'stock/item:view', 'look')).toEqual([])
    expect(checkbox(s.wrapper, 'stock/item:view').element.checked).toBe(true)
  })

  it('the list says of another needed box whether it is ticked now: not ticked, ticked just now, or ticked when saved', async () => {
    const s = await render('/people/roles/r-asst')
    await openList(s.wrapper, 'stock/item:view')
    expect(needs(s.wrapper, 'stock/item:view', 'move')).toEqual(['also needs «Move items»: not ticked'])
    expect(needs(s.wrapper, 'stock/item:view', 'swap')).toEqual(['also needs «Add items»: not ticked', 'also needs «Move items»: not ticked'])
    expect(needs(s.wrapper, 'stock/item:view', 'receive')).toEqual([
      'For a new item it also needs «Add items»: not ticked',
      'For a moved item it also needs «Move items»: not ticked',
    ])
    await checkbox(s.wrapper, 'stock/item:move').setValue(true)
    expect(needs(s.wrapper, 'stock/item:view', 'move')).toEqual(['also needs «Move items»: ticked'])
    expect(needs(s.wrapper, 'stock/item:view', 'receive')[1]).toBe('For a moved item it also needs «Move items»: ticked')
    // On a part's box the tool says the use the box is only for, and what it needs whole.
    await openList(s.wrapper, 'stock/item:add')
    expect(under(s.wrapper, 'stock/item:add', 'receive').get('[data-only]').text()).toBe('only for a new item')
    expect(needs(s.wrapper, 'stock/item:add', 'receive')).toEqual(['also needs «See items»: ticked'])
    expect(under(s.wrapper, 'stock/item:add', 'tidy').get('[data-only]').text()).toBe('only for a new one')
    expect(needs(s.wrapper, 'stock/item:add', 'tidy')).toEqual([])
    expect(under(s.wrapper, 'stock/item:add', 'swap').find('[data-only]').exists()).toBe(false)
    // The tick is not saved, so leaving the role is asked first.
    await s.router.push('/people/roles/r-full')
    await settle(s.wrapper)
    await answer(s.wrapper, 'Leave without saving')
    await openList(s.wrapper, 'stock/item:view')
    expect(needs(s.wrapper, 'stock/item:view', 'send')).toEqual(['also needs «Open a door»: ticked'])
  })

  it('a ticked box of a tool’s own act says once what the assistant still lacks, until that box is ticked or its own unticked', async () => {
    const s = await render('/people/roles/r-asst')
    // The role an assistant starts with has no such line.
    expect(lacks(s.wrapper)).toEqual([])
    await checkbox(s.wrapper, 'stock/item:view').setValue(false)
    await checkbox(s.wrapper, 'stock/item:move').setValue(true)
    expect(lacks(s.wrapper)).toEqual(['Needed by the assistant’s tools. Moving: an assistant still lacks «See items»'])
    expect(row(s.wrapper, 'stock/item:move').find('[data-lack]').exists()).toBe(true)
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    expect(lacks(s.wrapper)).toEqual([])
    await checkbox(s.wrapper, 'stock/item:view').setValue(false)
    await checkbox(s.wrapper, 'stock/item:move').setValue(false)
    expect(lacks(s.wrapper)).toEqual([])
  })

  it('a tool of three boxes says each missing one on its own line, and a box only one use needs says none', async () => {
    const s = await render('/people/roles/r-asst')
    // Its own box, with one of the other two ticked.
    await checkbox(s.wrapper, 'stock/item:add').setValue(true)
    expect(lacks(s.wrapper)).toEqual(['Needed by the assistant’s tools. Swapping: an assistant still lacks «Move items»'])
    await checkbox(s.wrapper, 'stock/item:view').setValue(false)
    expect(lacks(s.wrapper)).toEqual([
      'Needed by the assistant’s tools. Swapping: an assistant still lacks «Move items»',
      'Needed by the assistant’s tools. Swapping: an assistant still lacks «See items»',
    ])
  })

  it('a use that needs two boxes names both, under each other’s list and on one line of the tools’ page', async () => {
    const tools: AssistantToolsOptions = {
      groups: [{ key: 'goods', title: 'Goods' }],
      tools: [
        {
          key: 'pack',
          group: 'goods',
          reads: false,
          name: 'Pack an item',
          does: '',
          parts: [
            { box: 'stock/item:move', for: 'for a crate' },
            { box: 'bay/door:open', for: 'for a pallet' },
            { box: 'stock/item:add', for: 'for a crate' },
          ],
        },
      ],
    }
    const s = await render('/people/roles/r-none', { tools })
    await openList(s.wrapper, 'stock/item:move')
    expect(needs(s.wrapper, 'stock/item:move', 'pack')).toHaveLength(1)
    expect(needs(s.wrapper, 'stock/item:move', 'pack')[0]).toContain('«Add items»')
    await s.router.push('/people/assistants/tools')
    await settle(s.wrapper)
    const lines = toolRow(s.wrapper, 'pack').findAll('[data-part]').map((p) => norm(p.text()))
    expect(lines).toEqual(['For a crate: «Move items» + «Add items»', 'For a pallet: «Open a door»'])
  })

  it('a ticked box of either use of a tool’s own act says which box it needs for every use is missing', async () => {
    const tools: AssistantToolsOptions = {
      groups: [{ key: 'goods', title: 'Goods' }],
      tools: [
        {
          key: 'carry',
          group: 'goods',
          reads: false,
          name: 'Carry an item',
          does: '',
          short: 'Carrying',
          all: ['stock/item:view'],
          parts: [
            { box: 'stock/item:move', for: 'for own items' },
            { box: 'bay/door:open', for: 'for anyone’s items' },
          ],
          own: ['stock/item:move', 'bay/door:open'],
        },
      ],
    }
    const s = await render('/people/roles/r-none', { tools })
    const line = 'Needed by the assistant’s tools. Carrying: an assistant still lacks «See items»'
    await checkbox(s.wrapper, 'stock/item:move').setValue(true)
    expect(lacks(s.wrapper)).toEqual([line])
    expect(row(s.wrapper, 'stock/item:move').find('[data-lack]').exists()).toBe(true)
    await checkbox(s.wrapper, 'bay/door:open').setValue(true)
    expect(row(s.wrapper, 'bay/door:open').find('[data-lack]').exists()).toBe(true)
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    expect(lacks(s.wrapper)).toEqual([])
  })

  it('pressing the missing box’s name opens its closed group, gives it the focus and marks it for a moment, ticking nothing', async () => {
    const s = await render('/people/roles/r-door')
    const group = checkbox(s.wrapper, 'stock/item:view').element.closest('details')!
    group.open = false
    const before = ticks(s.wrapper)
    vi.useFakeTimers()
    await s.wrapper.get('[data-jump="stock/item:view"]').trigger('click')
    await s.wrapper.vm.$nextTick()
    await s.wrapper.vm.$nextTick()
    expect(group.open).toBe(true)
    expect(document.activeElement).toBe(checkbox(s.wrapper, 'stock/item:view').element)
    expect(row(s.wrapper, 'stock/item:view').attributes('data-marked-row')).toBeDefined()
    expect(row(s.wrapper, 'stock/item:view').classes()).toContain('outline-2')
    vi.advanceTimersByTime(2400)
    await s.wrapper.vm.$nextTick()
    expect(row(s.wrapper, 'stock/item:view').attributes('data-marked-row')).toBeDefined()
    vi.advanceTimersByTime(200)
    await s.wrapper.vm.$nextTick()
    expect(row(s.wrapper, 'stock/item:view').attributes('data-marked-row')).toBeUndefined()
    expect(ticks(s.wrapper)).toEqual(before)
  })

  it('the switch leaves only the marked rows, and the jump still reaches one', async () => {
    const s = await render('/people/roles/r-door')
    expect(s.wrapper.get('[data-switch="only-marked"]').element.closest('label')!.textContent!.trim()).toBe('Show only what the assistant needs')
    await s.wrapper.get('[data-switch="only-marked"]').setValue(true)
    expect(s.wrapper.findAll('[data-box]').map((r) => r.attributes('data-box'))).toEqual(['stock/item:view', 'stock/item:add', 'stock/item:move', 'bay/door:open'])
    const group = checkbox(s.wrapper, 'stock/item:view').element.closest('details')!
    group.open = false
    await s.wrapper.get('[data-jump="stock/item:view"]').trigger('click')
    await settle(s.wrapper)
    expect(group.open).toBe(true)
    expect(document.activeElement).toBe(checkbox(s.wrapper, 'stock/item:view').element)
  })

  it('a save made with the switch on keeps every tick, the hidden ones too, and the switch is not kept', async () => {
    const s = await render('/people/roles/r-door')
    await s.wrapper.get('[data-switch="only-marked"]').setValue(true)
    expect(s.wrapper.find('[data-box="stock/note:add"]').exists()).toBe(false)
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    // What the roles read answers once the save is in.
    answers[`GET ${T}/roles`] = { roles: roles().map((r) => (r.id === 'r-door' ? { ...r, permissions: [...r.permissions, 'stock/item:view'] } : r)) }
    await s.wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(s.wrapper)
    expect(calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ permissions: ['bay/door:open', 'stock/item:view', 'stock/note:add'] }])
    await s.router.push('/people/roles/r-asst')
    await settle(s.wrapper)
    expect(s.wrapper.get<HTMLInputElement>('[data-switch="only-marked"]').element.checked).toBe(false)
    expect(s.wrapper.find('[data-box="stock/note:add"]').exists()).toBe(true)
  })

  it('a restricted field’s box carries no mark', async () => {
    const s = await render('/people/roles/r-full')
    expect(row(s.wrapper, 'stock/item:viewField@price.1').findAll('[data-tool-mark], [data-act="box-tools"]')).toHaveLength(0)
  })
})

describe('the page of the assistant’s tools', () => {
  it('shows a tool needing one box, two, three, more for one use, only for its uses, or none, each with what it does and whether it changes data', async () => {
    const s = await render('/people/assistants/tools')
    const need = (key: string) => norm(toolRow(s.wrapper, key).get('[data-need]').text())
    expect(norm(toolRow(s.wrapper, 'look').text())).toContain('Lists the items.')
    expect(toolRow(s.wrapper, 'look').get('[data-mode]').text()).toBe('Reads only')
    expect(toolRow(s.wrapper, 'move').get('[data-mode]').text()).toBe('Changes data')
    expect(need('look')).toBe('Needs: «See items»')
    expect(need('move')).toBe('Needs all of: «Move items» + «See items»')
    expect(need('swap')).toBe('Needs all of: «Add items» + «Move items» + «See items»')
    const parts = (key: string) => toolRow(s.wrapper, key).findAll('[data-part]').map((p) => norm(p.text()))
    expect(need('receive')).toBe('Needs: «See items»')
    expect(parts('receive')).toEqual(['For a new item: «Add items»', 'For a moved item: «Move items»'])
    expect(toolRow(s.wrapper, 'tidy').find('[data-need]').exists()).toBe(false)
    expect(parts('tidy')).toEqual(['For a new one: «Add items»', 'For the ramp: «Open a door»'])
    expect(need('help')).toBe('No permission needed')
    expect(toolRow(s.wrapper, 'help').find('[data-roles]').exists()).toBe(false)
  })

  it('names the roles holding all of a tool’s boxes, and for one with uses of its own those holding less', async () => {
    const s = await render('/people/assistants/tools')
    expect(rolesNamed(s.wrapper, 'look', 'in')).toEqual(['Starter', 'Full'])
    expect(rolesNamed(s.wrapper, 'move', 'in')).toEqual(['Full'])
    expect(toolRow(s.wrapper, 'move').find('[data-roles="inSome"]').exists()).toBe(false)
    expect(rolesNamed(s.wrapper, 'swap', 'in')).toEqual(['Full'])
    expect(rolesNamed(s.wrapper, 'receive', 'inAll')).toEqual(['Full'])
    // Holding what it needs whole, but not every use's box; a role lacking that is in neither line.
    expect(rolesNamed(s.wrapper, 'receive', 'inSome')).toEqual(['Starter'])
    expect(rolesNamed(s.wrapper, 'tidy', 'inAll')).toEqual(['Full'])
    expect(rolesNamed(s.wrapper, 'tidy', 'inSome')).toEqual(['Some', 'Doorman'])
  })

  it('a tick not saved yet is not counted among the roles', async () => {
    const s = await render('/people/roles/r-none')
    await checkbox(s.wrapper, 'stock/item:view').setValue(true)
    await s.router.push('/people/assistants/tools')
    await settle(s.wrapper)
    await answer(s.wrapper, 'Leave without saving')
    expect(rolesNamed(s.wrapper, 'look', 'in')).toEqual(['Starter', 'Full'])
  })

  it('a box pressed on the page opens the role an assistant starts with, at that box', async () => {
    const s = await render('/people/assistants/tools')
    await toolRow(s.wrapper, 'send').get('[data-perm="bay/door:open"]').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.params.id).toBe('r-asst')
    expect(document.activeElement).toBe(checkbox(s.wrapper, 'bay/door:open').element)
    expect(checkbox(s.wrapper, 'bay/door:open').element.checked).toBe(false)
  })

  it('the search finds by a tool’s name or a box’s, says when nothing matches, and takes spaces for nothing', async () => {
    const s = await render('/people/assistants/tools')
    const search = s.wrapper.get('input[data-filter="tools"]')
    await search.setValue('pallet')
    expect(toolRows(s.wrapper)).toEqual(['shift'])
    await search.setValue('open a door')
    expect(toolRows(s.wrapper)).toEqual(['tidy', 'send'])
    await search.setValue('nothing like it')
    expect(toolRows(s.wrapper)).toEqual([])
    expect(s.wrapper.get('[data-note="no-tool"]').text()).toBe('Nothing matches.')
    await search.setValue('   ')
    expect(toolRows(s.wrapper)).toHaveLength(9)
  })

  it('is reached with no assistant yet, opens at its own address and reads nothing more; the tab leads back to the list', async () => {
    const first = await render('/people/assistants', { none: true })
    await first.wrapper.get('[data-act="assistant-tools"]').trigger('click')
    await settle(first.wrapper)
    expect(first.router.currentRoute.value.path).toBe('/people/assistants/tools')
    first.wrapper.unmount()

    const s = await render('/people/assistants/tools', { none: true })
    expect(toolRows(s.wrapper)).toHaveLength(9)
    expect(s.wrapper.find('[data-act="assistant-add-open"]').exists()).toBe(false)
    expect(calls.map((c) => c.url).sort()).toEqual([`${R}/config`, `${T}/access`, `${T}/roles`, `${T}/user-types`])
    await s.wrapper.get('[role="tab"][aria-selected="true"]').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/assistants')
  })

  it('is reached from a role’s page and from an opened assistant, whose role name leads to that role', async () => {
    const s = await render('/people/roles/r-full')
    await s.wrapper.get('[data-block="tool-marks"] [data-act="assistant-tools"]').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/assistants/tools')
    await s.router.push('/people/assistants/a1')
    await settle(s.wrapper)
    expect(s.wrapper.find('[data-panel="assistant"] [data-act="assistant-tools"]').exists()).toBe(true)
    await s.wrapper.get('[data-panel="assistant"] [data-role-link]').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r-asst')
  })

  it('every word on the page follows the reader’s language when it changes', async () => {
    const s = await render('/people/assistants/tools')
    s.i18n.global.locale.value = 'lv'
    await settle(s.wrapper)
    const page = norm(s.wrapper.get('[data-page="assistant-tools"]').text())
    expect(page).toContain('Asistenta rīki')
    expect(page).toContain('Apskatīt preces')
    expect(page).toContain('Vajag visas: «Pārvietot preces» + «Redzēt preces»')
    expect(page).toContain('Jaunai precei: «Pievienot preces»')
    expect(page).not.toContain('Look at items')
    expect(page).not.toContain('Needs')
  })

  it('lays out by the room it has: one column in a narrow one', async () => {
    const s = await render('/people/assistants/tools')
    expect(s.wrapper.get('[data-page="assistant-tools"]').classes()).toContain('@container')
    expect(toolRow(s.wrapper, 'look').classes()).toContain('@max-[720px]:grid-cols-[minmax(0,1fr)]')
  })
})
