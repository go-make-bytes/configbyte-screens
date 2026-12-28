// People & access against a stand-in coordinator relaying to a stand-in register,
// inside a memory-history router: what each address opens, how the Users list
// counts, filters and pages, every act's address and body, the words after each
// act, the refusals worded by the act that was made, and which lists an act reads
// again.
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import { ApiError } from '../lib/api'
import { localDay } from '../lib/format'
import type { AdminOptions, RoleSetting } from '../options'
import { configbyteScreens } from '../plugin'
import { adminRoutes } from '../routes'
import { usePeople } from '../stores/people'
import { useAdminSession, type Identity } from '../stores/session'
import PeopleAccessView from './PeopleAccessView.vue'

type Reply = { status: number; body: unknown }
interface Call {
  method: string
  url: string
  body: unknown
}

const R = '/api/configbyte/v1/sections/members'
const T = `${R}/tenants/W-1`

function dayAgo(n: number): string {
  return localDay(new Date(Date.now() - n * 86_400_000).toISOString())
}

const member = (over: Record<string, unknown>) => ({
  kind: 'person',
  status: 'active',
  administrator: false,
  arrival: false,
  serviceRoles: [],
  tenantRoles: [],
  userType: { id: 't-member', name: 'Member', labels: { lv: 'Dalībnieks' } },
  chartUserType: null,
  lastSignedInOn: null,
  ...over,
})

/** One of every kind of person, and a service. */
const members = () => [
  member({ id: 'm1', subjectKey: 'sub:A', displayName: 'Anna Admin', administrator: true, userType: { id: 't-clerk', name: 'Clerk' }, lastSignedInOn: dayAgo(0) }),
  member({ id: 'm2', subjectKey: 'sub:J', displayName: 'Jānis New', arrival: true, lastSignedInOn: dayAgo(1) }),
  member({ id: 'm3', subjectKey: 'sub:I', displayName: 'Ilze Invited', status: 'invited' }),
  member({
    id: 'm4',
    subjectKey: 'sub:K',
    displayName: 'Kārlis Picker',
    tenantRoles: [{ id: 'r1', name: 'Picker' }],
    userType: { id: 't-floor', name: 'Floor' },
    chartUserType: { id: 't-lead', name: 'Lead' },
    lastSignedInOn: dayAgo(41),
  }),
  member({ id: 'm5', subjectKey: 'sub:T', displayName: 'Toms Gone', status: 'revoked' }),
  member({ id: 'm6', subjectKey: 'sub:B', displayName: 'Anna Bērziņa', tenantRoles: [{ id: 'r2', name: 'Worker' }], lastSignedInOn: dayAgo(3) }),
  member({ id: 's1', subjectKey: 'svc:printer', displayName: 'Label printer', kind: 'service' }),
]

/** More people, each holding a role, so none is an arrival. */
const crowd = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    member({ id: `x${i}`, subjectKey: `sub:x${i}`, displayName: `Extra ${String(i).padStart(2, '0')}`, tenantRoles: [{ id: 'r2', name: 'Worker' }], lastSignedInOn: dayAgo(1) }),
  )

/** More people who hold nothing across the workspace. */
const arrivals = (n: number) =>
  Array.from({ length: n }, (_, i) => member({ id: `a${i}`, subjectKey: `sub:a${i}`, displayName: `Arrival ${i + 1}`, arrival: true, lastSignedInOn: dayAgo(2) }))

const roles = () => [
  {
    id: 'r1',
    name: 'Picker',
    description: '',
    permissions: ['orders/order:view', 'stock/shelf:view', 'orders/order:viewField@price.1', 'other/thing:do', 'orders/order:archive'],
  },
  { id: 'r2', seed: 'worker', name: 'Worker', labels: { lv: 'Strādnieks' }, description: 'Does the work', permissions: ['orders/order:view'] },
  // A role made in Latvian, with its English name.
  { id: 'r3', name: 'Noliktavas pārzinis', labels: { en: 'Storekeeper' }, description: 'Keeps the stock', permissions: [] },
]

// Each carries the count the register still sends beside it; nothing here reads it.
const userTypes = () => [
  { id: 't-member', name: 'Member', labels: { lv: 'Dalībnieks' }, description: 'Everyone who joins.', permissions: [], members: 99, corporateLoginDefault: false, workspaceDefault: true },
  { id: 't-clerk', name: 'Clerk', description: '', permissions: ['orders/order:create'], members: 77, corporateLoginDefault: true, workspaceDefault: false },
  { id: 't-floor', name: 'Floor', description: '', permissions: [], members: 0, corporateLoginDefault: false, workspaceDefault: false },
  { id: 't-lead', name: 'Lead', description: '', permissions: [], members: 5, corporateLoginDefault: false, workspaceDefault: false },
]

const positions = () => [
  { id: 'pos1', name: 'Lead position', userTypeId: 't-lead', people: [{ userId: 'm4' }] },
  { id: 'pos2', name: 'Counter', userTypeId: '', people: [{ userId: 'm1' }] },
]

const vocabulary = {
  schema: 'members-config/1',
  services: [
    {
      key: 'orders',
      displayName: 'Order service',
      permissions: [
        { feature: 'order', act: 'view', description: 'See orders', class: 'ordinary', plane: 'object', labels: { lv: 'Redzēt pasūtījumus' } },
        { feature: 'order', act: 'create', description: 'Register an order', class: 'ordinary', plane: 'tenant' },
        { feature: 'order/note', act: 'add', description: 'Add a note to an order', class: 'ordinary', plane: 'object' },
        { feature: 'setup/kinds', act: 'manage', description: 'Define order kinds', class: 'tenantConfiguration', plane: 'tenant' },
        { feature: 'order', act: 'viewField', description: 'See a restricted order field', class: 'perField', plane: 'object' },
        { feature: 'order', act: 'archive', description: 'Archive an order', class: 'ordinary', plane: 'object', retired: true },
      ],
    },
    { key: 'stock', displayName: 'Stock service', permissions: [{ feature: 'shelf', act: 'view', description: 'See shelves', class: 'ordinary', plane: 'object' }] },
    { key: 'oversight', displayName: 'Oversight', permissions: [{ feature: 'order', act: 'view', description: 'See what those below see', class: 'ordinary', plane: 'chart' }] },
  ],
}

const held = {
  orders: ['orders/order:view', 'orders/order:create', 'orders/order/note:add', 'orders/setup/kinds:manage', 'orders/order:viewField'],
  stock: ['stock/shelf:view'],
  oversight: ['oversight/order:view'],
  members: ['membership:admin'],
}

const words = {
  en: {
    host: {
      product: 'acme',
      never: 'never',
      groups: { orders: 'Orders', notes: 'Notes', restricted: 'Restricted fields' },
      guard: { every: 'Everyone with this role will see every «{field}».', own: 'Everyone with this role will see their own «{field}».' },
      setting: {
        word: 'The creator becomes its',
        note: 'Whoever makes one is placed with this role.',
        saved: 'Saved: the creator becomes its «{role}».',
        holds: 'The creator becomes its «{role}». Choose another role for the creator first.',
        refused: '«{role}» could not be chosen: the host does not know it yet.',
      },
    },
  },
}

let calls: Call[] = []
let answers: Record<string, Reply[]> = {}

function stub(extra: Record<string, Reply | Reply[]> = {}, people: unknown[] = members()) {
  calls = []
  const base: Record<string, Reply | Reply[]> = {
    [`GET ${T}/access`]: { status: 200, body: { members: people } },
    [`GET ${T}/roles`]: { status: 200, body: { roles: roles() } },
    [`GET ${T}/user-types`]: { status: 200, body: { userTypes: userTypes() } },
    [`GET ${R}/config`]: { status: 200, body: vocabulary },
    [`GET ${T}/chart/positions`]: { status: 200, body: { included: true, positions: positions() } },
  }
  answers = Object.fromEntries(Object.entries({ ...base, ...extra }).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]))
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
      const queue = answers[`${method} ${url}`] ?? [{ status: 404, body: { code: 'err:test:noSuchRoute' } }]
      const reply = queue.length > 1 ? queue.shift()! : queue[0]!

      return { ok: reply.status < 400, status: reply.status, headers: new Headers(), json: async () => reply.body } as unknown as Response
    }),
  )
}

async function settle(wrapper: { vm: { $nextTick: () => Promise<unknown> } }) {
  for (let pass = 0; pass < 8; pass += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
  }
}

/** The host's creator setting: what it holds, and what a write does. */
function creator(over: Partial<RoleSetting> = {}): RoleSetting {
  return {
    key: 'creatorRole',
    word: 'host.setting.word',
    note: 'host.setting.note',
    read: vi.fn(async () => 'r2'),
    write: vi.fn(async () => undefined),
    saved: 'host.setting.saved',
    holds: 'host.setting.holds',
    ...over,
  }
}

function hostOptions(setting: RoleSetting[] = []): AdminOptions {
  return {
    product: 'host.product',
    never: 'host.never',
    sections: {},
    carries: [],
    register: 'members',
    roles: {
      groups: [
        { word: 'host.groups.orders', prefixes: ['orders/order:'] },
        { word: 'host.groups.notes', prefixes: ['orders/order/note:'] },
      ],
      fields: vi.fn(async () => [{ permission: 'orders/order:viewField@price.2', name: 'Price', group: 'host.groups.restricted' }]),
      guard: (_box, ticks) => (ticks.includes('orders/order:view') ? { key: 'host.guard.every' } : { key: 'host.guard.own' }),
      settings: setting,
    },
  }
}

/** A company one of whose products prints contacts, as the sign-in answer says it. */
const PRINTING = { name: 'Kalns', entitlements: [{ service: 'orders', feature: '' }], printsContacts: true }

async function render(
  input: { url?: string; locale?: string; options?: AdminOptions; pinia?: ReturnType<typeof createPinia>; tenant?: string; workspace?: Identity['workspace'] } = {},
) {
  const pinia = input.pinia ?? createPinia()
  setActivePinia(pinia)
  const session = useAdminSession()
  session.me = {
    subject: 'sub:A',
    name: 'Anna Admin',
    loginMethod: 'an ID card',
    loa: 'high',
    tenant: input.tenant ?? 'W-1',
    workspace: 'workspace' in input ? input.workspace : PRINTING,
    sections: held,
    presentation: { displayName: 'Kalns', locale: 'en', personLocale: null, deploymentLocale: 'en' },
  }
  session.order = ['orders', 'stock', 'members']
  session.resolved = true
  const i18n = createI18n({ legacy: false, locale: input.locale ?? 'en', fallbackLocale: 'en', messages: structuredClone(words) })
  const router = createRouter({ history: createMemoryHistory(), routes: adminRoutes() })
  await router.push(input.url ?? '/people')
  await router.isReady()
  const options = input.options ?? hostOptions()
  const wrapper = mount(PeopleAccessView, { global: { plugins: [pinia, i18n, router, configbyteScreens(i18n, options)] } })
  await settle(wrapper)

  return { wrapper, router, options, pinia }
}

type Shown = Awaited<ReturnType<typeof render>>
type W = Shown['wrapper']
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const button = (wrapper: W, text: string) => wrapper.findAll('button').find((b) => norm(b.text()) === text)!
const writes = () => calls.filter((c) => c.method !== 'GET')
// A read by the end of its path: the coordinator's own address holds `/config` too.
const reads = (part: string) => calls.filter((c) => c.method === 'GET' && c.url.split('?')[0]!.endsWith(part)).length
const go = async (s: Shown, path: string) => {
  await s.router.push(path)
  await settle(s.wrapper)
}
const people = (wrapper: W) => wrapper.findAll('ul[aria-label="People"] > li')
const rowOf = (wrapper: W, name: string) => people(wrapper).find((r) => r.text().includes(name))!
/** One of the counts that filter: the strip's buttons are the only ones that say whether they are pressed. */
const chip = (wrapper: W, label: string) => wrapper.findAll('button[aria-pressed]').find((b) => norm(b.text()).startsWith(`${label} `))!
/** One of the radio choices, whose words are drawn twice for its width. */
const choice = (wrapper: W, label: string) => wrapper.findAll('[role="radio"]').find((b) => b.text().startsWith(label))!
const range = (wrapper: W) => norm(wrapper.get('nav[aria-label="Pages"] > span').text())

beforeEach(() => {
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('People & access › the address and the head', () => {
  it('says the workspace, the title once, the counts from the reads already made, and a count on each tab', async () => {
    stub()
    const { wrapper } = await render()
    expect(wrapper.get('h1').text()).toBe('People & access')
    expect(wrapper.text()).toContain('Workspace')
    // Five people hold access, one of them an administrator, and one service acts here.
    expect(norm(wrapper.get('header').text())).toContain('5 people · 1 administrator · 1 service')
    expect(wrapper.findAll('[role="tab"]').map((t) => norm(t.text()))).toEqual(['Users 5', 'Roles 3', 'User types 4'])
  })

  it('opens each tab at its own address, and marks the tab while one of its items is open', async () => {
    stub()
    const s = await render()
    await s.wrapper.get('[role="tab"]:nth-child(2)').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/roles')
    await s.wrapper.get('[role="tab"]:nth-child(3)').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/user-types')
    await go(s, '/people/roles/r1')
    expect(s.wrapper.get('[role="tab"][aria-selected="true"]').text()).toContain('Roles')
    await go(s, '/people/user-types/t-clerk')
    expect(s.wrapper.get('[role="tab"][aria-selected="true"]').text()).toContain('User types')
  })

  it('opens the list an address belongs to when it names something the lists do not hold', async () => {
    stub()
    const s = await render({ url: '/people/users/nobody' })
    expect(s.router.currentRoute.value.path).toBe('/people')
    await go(s, '/people/roles/zzz')
    expect(s.router.currentRoute.value.path).toBe('/people/roles')
    await go(s, '/people/user-types/zzz')
    expect(s.router.currentRoute.value.path).toBe('/people/user-types')
  })

  it('reads the register through the coordinator only, each list once, the chart and the fields when first needed', async () => {
    stub()
    const s = await render()
    expect(calls.every((c) => c.url.startsWith(`${R}/`))).toBe(true)
    expect([reads('/access'), reads('/roles'), reads('/user-types'), reads('/config'), reads('/chart/positions')]).toEqual([1, 1, 1, 1, 0])
    await go(s, '/people/users/m4')
    await go(s, '/people/users/m1')
    expect(reads('/chart/positions')).toBe(1)
    expect(s.options.roles?.fields).not.toHaveBeenCalled()
    await go(s, '/people/roles')
    await go(s, '/people/roles/r1')
    await go(s, '/people/user-types')
    expect(s.options.roles?.fields).toHaveBeenCalledTimes(1)
    expect([reads('/access'), reads('/roles'), reads('/user-types'), reads('/chart/positions')]).toEqual([1, 1, 1, 1])
  })

  it.each([
    [403, { code: 'err:membership:notMember' }, 'You are no longer an administrator of this workspace, so nothing was changed. Sign in again to see what is yours.'],
    [503, { code: 'err:upstream:down' }, 'The admin service did not answer, so the people of this workspace could not be read. Try again.'],
    [500, { code: 'err:membership:broken', title: 'The register is being moved' }, 'The people of this workspace could not be read: The register is being moved'],
    [500, {}, 'The people of this workspace could not be read. Try again.'],
  ])('says so in words when the register cannot be read (%s)', async (status, body, said) => {
    stub({ [`GET ${T}/access`]: { status, body } })
    const { wrapper } = await render()
    const shown = wrapper.get('[data-state="failed"]').text()
    expect(shown).toBe(said)
    expect(wrapper.text()).not.toContain('err:')
    expect(wrapper.text()).not.toContain('HTTP')
  })

  it('says a read that never reached the register as the service not answering', async () => {
    stub()
    ;(globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      throw new TypeError('Failed to fetch')
    })
    const { wrapper } = await render()
    expect(wrapper.get('[data-state="failed"]').text()).toBe('The admin service did not answer, so the people of this workspace could not be read. Try again.')
    expect(wrapper.text()).not.toContain('Failed to fetch')
  })

  it.each([
    ['/people/roles/r1', 'Roles', '/people/roles'],
    ['/people/roles/new', 'Roles', '/people/roles'],
    ['/people/users/m4', 'Users', '/people'],
    ['/people/user-types/t-clerk', 'User types', '/people/user-types'],
    ['/people/user-types/new', 'User types', '/people/user-types'],
  ])('goes to the tab’s list when the chosen tab is pressed on an item page (%s)', async (from, tabName, to) => {
    stub()
    const s = await render({ url: from })
    expect(s.router.currentRoute.value.path).toBe(from)
    const tab = s.wrapper.findAll('[role="tab"]').find((t) => norm(t.text()).startsWith(tabName))!
    expect(tab.attributes('aria-selected')).toBe('true')
    await tab.trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe(to)
  })

  it('shows nothing of the workspace before while another one is read, and drops a late answer for it', async () => {
    const W2 = `${R}/tenants/W-2`
    const two = member({ id: 'm9', subjectKey: 'sub:Z', displayName: 'Zane Muižniece', tenantRoles: [{ id: 'r9', name: 'Packer' }] })
    stub({
      [`GET ${W2}/access`]: { status: 200, body: { members: [two] } },
      [`GET ${W2}/roles`]: { status: 200, body: { roles: [] } },
      [`GET ${W2}/user-types`]: { status: 200, body: { userTypes: [] } },
    })
    const first = await render()
    expect(first.wrapper.text()).toContain('Anna Admin')
    first.wrapper.unmount()

    // Workspace 2's reads are held while the screen opens on it.
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const fetch = globalThis.fetch as unknown as Mock<(url: string, init?: RequestInit) => Promise<Response>>
    const real = fetch.getMockImplementation()!
    fetch.mockImplementation((url: string, init?: RequestInit) => (url.startsWith(W2) ? gate.then(() => real(url, init)) : real(url, init)))
    const { wrapper } = await render({ pinia: first.pinia, tenant: 'W-2' })
    expect(wrapper.text()).not.toContain('Anna Admin')
    expect(wrapper.text()).not.toContain('Kārlis Picker')
    expect(wrapper.text()).not.toContain('5 people')
    expect(wrapper.text()).toContain('Reading who is in the workspace…')
    expect(wrapper.findAll('[role="tab"]').map((t) => norm(t.text()))).toEqual(['Users', 'Roles', 'User types'])
    release()
    await settle(wrapper)
    expect(wrapper.text()).toContain('Zane Muižniece')
    expect(wrapper.text()).not.toContain('Anna Admin')
    expect(wrapper.findAll('[role="tab"]').map((t) => norm(t.text()))).toEqual(['Users 1', 'Roles 0', 'User types 0'])

    // And an answer for workspace 1 that arrives after workspace 2 was opened is not shown.
    stub({
      [`GET ${W2}/access`]: { status: 200, body: { members: [two] } },
      [`GET ${W2}/roles`]: { status: 200, body: { roles: [] } },
      [`GET ${W2}/user-types`]: { status: 200, body: { userTypes: [] } },
    })
    wrapper.unmount()
    let late!: () => void
    const slow = new Promise<void>((resolve) => {
      late = resolve
    })
    const next = globalThis.fetch as unknown as Mock<(url: string, init?: RequestInit) => Promise<Response>>
    const base = next.getMockImplementation()!
    next.mockImplementation((url: string, init?: RequestInit) => (url.startsWith(T) ? slow.then(() => base(url, init)) : base(url, init)))
    const third = await render({ pinia: first.pinia, tenant: 'W-1' })
    const store = usePeople()
    await store.open({ section: 'members', tenant: 'W-2' })
    late()
    await settle(third.wrapper)
    expect(store.members.map((m) => m.displayName)).toEqual(['Zane Muižniece'])
    expect(store.roles).toEqual([])
    expect(third.wrapper.text()).toContain('Zane Muižniece')
    expect(third.wrapper.text()).not.toContain('Anna Admin')
  })
})

describe('People & access › Users', () => {
  it('shows a dash for a last sign-in day that cannot be read, never the value', async () => {
    stub(undefined, [member({ id: 'm1', subjectKey: 'sub:A', displayName: 'Anna Admin', administrator: true, lastSignedInOn: 'last tuesday-ish' })])
    const { wrapper } = await render()
    const row = norm(people(wrapper)[0]!.text())
    expect(row).toContain('—')
    expect(row).not.toContain('tuesday')
  })

  it('lists the people by name with what they hold, machines apart, and who lost access only on request', async () => {
    stub()
    const { wrapper } = await render()
    const rows = people(wrapper).map((r) => norm(r.text()))
    expect(rows).toHaveLength(5)
    expect(rows[0]).toContain('Anna Admin')
    expect(rows[0]).toContain('✓ Administrator')
    expect(rows[0]).toContain('today')
    expect(rows[1]).toContain('Anna Bērziņa')
    expect(rows[1]).toContain('3 days ago')
    expect(rows[2]).toContain('Ilze Invited')
    expect(rows[2]).toContain('invited, not signed in here yet')
    expect(rows[3]).toContain('Jānis New')
    expect(rows[3]).toContain('yesterday')
    // The user type in force is the chart position's while the person sits in one.
    expect(rows[4]).toContain('Lead')
    expect(rows[4]).toContain('Picker')
    expect(rows[4]).toContain('41 days ago')
    expect(rows[4]).toContain('41 days away')
    expect(wrapper.text()).not.toContain('Toms Gone')
    expect(wrapper.get('[data-block="machines"]').text()).toContain('Label printer')
    expect(wrapper.text()).toContain('Show people who lost access')

    await wrapper.get('input[data-filter="lost"]').setValue(true)
    await settle(wrapper)
    expect(rowOf(wrapper, 'Toms Gone').text()).toContain('no access any more')
  })

  it('has no person open on arrival, and a row opens one at its own address, beside the list', async () => {
    stub()
    const s = await render()
    expect(s.wrapper.find('[data-panel]').exists()).toBe(false)
    await rowOf(s.wrapper, 'Kārlis Picker').get('a').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/users/m4')
    expect(s.wrapper.get('[data-panel]').text()).toContain('Kārlis Picker')
    // The list stays, with the open person marked.
    expect(people(s.wrapper)).toHaveLength(5)
    expect(['true', 'page']).toContain(rowOf(s.wrapper, 'Kārlis Picker').get('a').attributes('aria-current'))
  })

  it('opens a person from their address, and the way back from a person alone is the list', async () => {
    stub()
    const s = await render({ url: '/people/users/m2' })
    expect(s.wrapper.get('[data-panel]').text()).toContain('Jānis New')
    const back = s.wrapper.findAll('button').find((b) => norm(b.text()) === '‹Users')!
    await back.trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people')
    expect(s.wrapper.find('[data-panel]').exists()).toBe(false)
  })

  it('counts each filter by the people it shows, with and without those who lost access', async () => {
    stub()
    const { wrapper } = await render()
    const shown = async (label: string) => {
      await chip(wrapper, label).trigger('click')
      await settle(wrapper)

      return [Number(norm(chip(wrapper, label).text()).split(' ').pop()), people(wrapper).length]
    }
    for (const withLost of [false, true]) {
      await wrapper.get('input[data-filter="lost"]').setValue(withLost)
      await settle(wrapper)
      for (const label of ['Everyone', 'Administrators', 'Nothing across the workspace', 'Has not signed in here yet', 'Not signed in for 30 days']) {
        const [count, rows] = await shown(label)
        expect(count, `${label} (lost access shown: ${withLost})`).toBe(rows)
      }
    }
    // Spelled out for the fixture: everyone, administrators, nothing, not signed in, away.
    await wrapper.get('input[data-filter="lost"]').setValue(false)
    await settle(wrapper)
    expect(['Everyone', 'Administrators', 'Nothing across the workspace', 'Has not signed in here yet', 'Not signed in for 30 days'].map((l) => norm(chip(wrapper, l).text()))).toEqual([
      'Everyone 5',
      'Administrators 1',
      'Nothing across the workspace 1',
      'Has not signed in here yet 1',
      'Not signed in for 30 days 1',
    ])
  })

  it('draws no raw value in a cell: an empty administrator or user type stays empty', async () => {
    stub()
    const { wrapper } = await render()
    const row = (name: string) => people(wrapper).find((r) => norm(r.get('b').text()) === name)!
    expect(row('Anna Admin').get('[data-administrator]').text()).toBe('✓ Administrator')
    for (const name of ['Anna Bērziņa', 'Jānis New', 'Ilze Invited']) {
      expect(row(name).get('[data-administrator]').text()).toBe('')
      expect(row(name).text()).not.toMatch(/\bfalse\b|\btrue\b|\bnull\b|\[object Object\]/)
    }
  })

  it('narrows by user type, by role and by name together, and finds a folded name', async () => {
    stub()
    const { wrapper } = await render()
    await wrapper.get('input[data-filter="find"]').setValue('berzina')
    await settle(wrapper)
    expect(people(wrapper).map((r) => norm(r.get('b').text()))).toEqual(['Anna Bērziņa'])
    await wrapper.get('input[data-filter="find"]').setValue('anna')
    await settle(wrapper)
    expect(people(wrapper)).toHaveLength(2)
    await wrapper.get('select[data-filter="role"]').setValue('r2')
    await settle(wrapper)
    expect(people(wrapper)).toHaveLength(1)
    await wrapper.get('select[data-filter="user-type"]').setValue('t-clerk')
    await settle(wrapper)
    expect(wrapper.get('[data-note="no-match"]').text()).toContain('Nobody matches.')
    // The user type matched is the one in force: the chart's.
    await button(wrapper, 'Show everyone').trigger('click')
    await settle(wrapper)
    await wrapper.get('select[data-filter="user-type"]').setValue('t-lead')
    await settle(wrapper)
    expect(people(wrapper).map((r) => r.text())).toHaveLength(1)
    expect(people(wrapper)[0]!.text()).toContain('Kārlis Picker')
  })

  it('goes 25 to a page, says where it is, and goes back to the first page when the filter changes', async () => {
    stub({}, [...members(), ...crowd(30)])
    const { wrapper } = await render()
    expect(people(wrapper)).toHaveLength(25)
    expect(range(wrapper)).toBe('1–25 of 35')
    await wrapper.get('button[aria-label="Next page"]').trigger('click')
    await settle(wrapper)
    expect(people(wrapper)).toHaveLength(10)
    expect(range(wrapper)).toBe('26–35 of 35')
    await wrapper.get('input[data-filter="find"]').setValue('extra')
    await settle(wrapper)
    expect(range(wrapper)).toBe('1–25 of 30')
  })

  it('turns the list to the page of the person opened', async () => {
    stub({}, [...members(), ...crowd(30)])
    const s = await render({ url: '/people/users/m4' })
    // Kārlis sorts after every Extra, so he is on the second page.
    expect(range(s.wrapper)).toBe('26–35 of 35')
  })

  it('names the first five who hold nothing, then turns on the count for the rest', async () => {
    stub({}, [...members(), ...arrivals(7)])
    const s = await render()
    const band = s.wrapper.get('[data-block="arrivals"]')
    expect(band.get('h3').text()).toBe('Nothing across the workspace yet (8)')
    expect(band.text()).toContain('They hold no role, no user type box and no position in the chart.')
    // By name, each with when they last signed in.
    const named = band.findAll('button').filter((b) => b.attributes('data-act') !== 'band-more')
    expect(named.map((b) => norm(b.text()))).toEqual(['Arrival 1 2 days ago', 'Arrival 2 2 days ago', 'Arrival 3 2 days ago', 'Arrival 4 2 days ago', 'Arrival 5 2 days ago'])
    expect(norm(band.get('[data-act="band-more"]').text())).toBe('+ 3 more')
    await band.get('[data-act="band-more"]').trigger('click')
    await settle(s.wrapper)
    expect(chip(s.wrapper, 'Nothing across the workspace').attributes('aria-pressed')).toBe('true')
    expect(people(s.wrapper)).toHaveLength(8)
    // A name in the band opens that person.
    await named[0]!.trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/users/a0')
  })

  it('has no band when nobody holds nothing', async () => {
    stub({}, crowd(2))
    const { wrapper } = await render()
    expect(wrapper.find('[data-block="arrivals"]').exists()).toBe(false)
  })

  it('draws the user type the chart gives apart, with its note', async () => {
    stub()
    const { wrapper } = await render()
    const given = rowOf(wrapper, 'Kārlis Picker').get('[title="given by their position in the chart"]')
    expect(given.text()).toContain('Lead')
    expect(given.classes()).toContain('border-dashed')
    expect(given.text()).toContain('given by their position in the chart')
    // One the person holds themselves is drawn plain.
    expect(rowOf(wrapper, 'Anna Admin').find('[title]').exists()).toBe(false)
  })

  it('links to History at the person, and says what the chart says of their user type', async () => {
    stub()
    const s = await render({ url: '/people/users/m4' })
    expect(s.wrapper.get('[data-panel] a[data-link="history"]').attributes('href')).toBe('/history?who=m4')
    expect(s.wrapper.get('[data-panel] a[data-link="history"]').text()).toBe('See what Kārlis did, in History →')
    expect(s.wrapper.get('[data-note="chart-type"]').text()).toBe(
      'Their position «Lead position» in the chart of authority gives «Lead», which is the one in force while they sit there. «Floor», set here, applies again when they leave it.',
    )
    await go(s, '/people/users/m1')
    expect(s.wrapper.get('[data-note="chart-type"]').text()).toBe(
      'In the chart of authority: «Counter», which gives no user type, so the one set here is in force.',
    )
    // A person who lost access keeps their history.
    await s.wrapper.get('input[data-filter="lost"]').setValue(true)
    await go(s, '/people/users/m5')
    expect(s.wrapper.get('[data-panel]').text()).toContain('Their history stays. Giving access back is a new invitation.')
    expect(s.wrapper.get('[data-panel] a[data-link="history"]').attributes('href')).toBe('/history?who=m5')
    // Their note went with their access, and none is offered to write on them again.
    expect(s.wrapper.find('[data-block="note"]').exists()).toBe(false)
  })

  it('gives a person a user type at once, says so, and reads only the people again', async () => {
    stub({ [`PUT ${T}/users/m2/user-type`]: { status: 200, body: {} } })
    const s = await render({ url: '/people/users/m2' })
    await s.wrapper.get('[data-act="user-type"]').setValue('t-clerk')
    await settle(s.wrapper)
    expect(writes()).toEqual([{ method: 'PUT', url: `${T}/users/m2/user-type`, body: { userTypeId: 't-clerk' } }])
    expect(s.wrapper.get('[data-said="said"]').text()).toBe("Jānis New's user type is now «Clerk».")
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([2, 1, 1])
  })

  it('gives a role and takes one away, each in its own act', async () => {
    stub({
      [`POST ${R}/users/m2/roles?tenant=W-1`]: { status: 200, body: {} },
      [`DELETE ${R}/users/m4/roles?roleId=r1&tenant=W-1`]: { status: 200, body: {} },
    })
    const s = await render({ url: '/people/users/m2' })
    // A role already held is shown, and cannot be chosen again.
    await s.wrapper.get('[data-act="give-role"]').setValue('r1')
    await settle(s.wrapper)
    expect(writes()[0]).toEqual({ method: 'POST', url: `${R}/users/m2/roles?tenant=W-1`, body: { roleId: 'r1' } })
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('Jānis New now holds «Picker».')

    await go(s, '/people/users/m4')
    expect(s.wrapper.findAll('[data-act="give-role"] option').find((o) => o.text() === 'Picker')!.attributes('disabled')).toBeDefined()
    await s.wrapper.get('button[aria-label="Take «Picker» away"]').trigger('click')
    await settle(s.wrapper)
    expect(writes()[1]).toMatchObject({ method: 'DELETE', url: `${R}/users/m4/roles?roleId=r1&tenant=W-1` })
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('«Picker» was taken from Kārlis Picker.')
  })

  it('says the last administrator cannot be unticked, and leaves the box ticked', async () => {
    stub({ [`DELETE ${T}/administrators/m1`]: { status: 409, body: { code: 'err:request:conflict', detail: 'the register said so' } } })
    const { wrapper } = await render({ url: '/people/users/m1' })
    const box = wrapper.get('[data-act="administrator"]')
    await box.setValue(false)
    await settle(wrapper)
    expect(wrapper.get('[data-said="refused"]').text()).toBe(
      "Anna Admin is this workspace's last administrator. Make someone else an administrator first.",
    )
    expect((box.element as HTMLInputElement).checked).toBe(true)
  })

  it('says nothing was changed when the person stopped being an administrator meanwhile', async () => {
    stub({ [`PUT ${T}/administrators/m2`]: { status: 403, body: { code: 'err:membership:notMember' } } })
    const { wrapper } = await render({ url: '/people/users/m2' })
    await wrapper.get('[data-act="administrator"]').setValue(true)
    await settle(wrapper)
    expect(wrapper.get('[data-said="refused"]').text()).toBe(
      'You are no longer an administrator of this workspace, so nothing was changed. Sign in again to see what is yours.',
    )
  })

  it('takes away all access only after it is asked, in place', async () => {
    stub({ [`DELETE ${R}/users/m4?tenant=W-1`]: { status: 200, body: {} } })
    const { wrapper } = await render({ url: '/people/users/m4' })
    await button(wrapper, 'Take away all access').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([])
    expect(wrapper.get('[role="group"]:not([aria-label])').text()).toContain('Kārlis Picker can no longer sign in to this workspace')
    await button(wrapper, 'Take it away').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([{ method: 'DELETE', url: `${R}/users/m4?tenant=W-1`, body: undefined }])
    expect(wrapper.get('[data-said="said"]').text()).toBe('Kārlis Picker has no access any more.')
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([2, 1, 1])
  })

  it('says the deployment’s last admin keeps their access, with their name, in English and in Latvian, and the person stays in the list', async () => {
    const refusal = { status: 409, body: { code: 'err:membership:last_deployment_admin' } }
    stub({ [`DELETE ${R}/users/m4?tenant=W-1`]: refusal })
    const english = await render({ url: '/people/users/m4' })
    await button(english.wrapper, 'Take away all access').trigger('click')
    await settle(english.wrapper)
    await button(english.wrapper, 'Take it away').trigger('click')
    await settle(english.wrapper)
    expect(english.wrapper.get('[data-said="refused"]').text()).toBe(
      'Kārlis Picker is this deployment’s last admin, so their access was not ended. Add another under Deployment › Deployment admins first.',
    )
    expect(writes()).toHaveLength(1)
    await go(english, '/people')
    expect(rowOf(english.wrapper, 'Kārlis Picker').exists()).toBe(true)

    stub({ [`DELETE ${R}/users/m4?tenant=W-1`]: refusal })
    const latvian = await render({ url: '/people/users/m4', locale: 'lv' })
    await button(latvian.wrapper, 'Noņemt visu piekļuvi').trigger('click')
    await settle(latvian.wrapper)
    await button(latvian.wrapper, 'Noņemt').trigger('click')
    await settle(latvian.wrapper)
    expect(latvian.wrapper.get('[data-said="refused"]').text()).toBe(
      'Šī izvietojuma pēdējais administrators: Kārlis Picker. Piekļuve netika noņemta. Vispirms pievienojiet vēl vienu sadaļā Izvietojums › Izvietojuma administratori.',
    )
  })

  it('keeps the sentence of today for the same act refused 409 with another code', async () => {
    stub({ [`DELETE ${R}/users/m4?tenant=W-1`]: { status: 409, body: { code: 'err:request:conflict', detail: 'the register said so' } } })
    const { wrapper } = await render({ url: '/people/users/m4' })
    await button(wrapper, 'Take away all access').trigger('click')
    await settle(wrapper)
    await button(wrapper, 'Take it away').trigger('click')
    await settle(wrapper)
    // Today a 409 of this act is read as the workspace's own last administrator, whatever its code.
    expect(wrapper.get('[data-said="refused"]').text()).toBe(
      "Kārlis Picker is this workspace's last administrator. Make someone else an administrator first.",
    )
  })

  it('gathers the same people by access, naming the first five of a long list', async () => {
    stub({}, [...members(), ...arrivals(8)])
    const { wrapper } = await render()
    await choice(wrapper, 'By access').trigger('click')
    await settle(wrapper)
    const text = norm(wrapper.get('[data-view="access"]').text())
    expect(text).toContain('Picker role · 1')
    expect(text).toContain('Kārlis Picker')
    expect(text).toContain('Lead user type · 1')
    // A user type says what it holds in the words its service declares.
    expect(text).toContain('Clerk user type · 1 · Register an order')
    expect(text).toContain('Floor user type · 0 · holds nothing')
    // Member: Jānis, Ilze, Anna Bērziņa and eight arrivals; five are named.
    expect(text).toContain('Member user type · 11')
    expect(text).toContain('+ 6 more')
    expect(wrapper.find('[data-panel]').exists()).toBe(false)
  })
})

describe('People & access › Roles', () => {
  it('lists each role with what it is for, its boxes of those it can be given, and whether it shipped', async () => {
    stub()
    const s = await render({ url: '/people/roles' })
    const rows = s.wrapper.findAll('ul[aria-label="Roles"] > li').map((r) => r.text())
    expect(rows).toHaveLength(3)
    for (const [row, pieces] of [
      [rows[0]!, ['Picker', 'no description yet', '3 of 6 boxes', 'made here']],
      [rows[1]!, ['Worker', 'Does the work', '1 of 5 boxes', 'shipped']],
      [rows[2]!, ['Noliktavas pārzinis', 'Keeps the stock', '0 of 5 boxes', 'made here']],
    ] as [string, string[]][]) {
      for (const piece of pieces) expect(row).toContain(piece)
    }
    expect(s.wrapper.get('a[data-act="new-role"]').attributes('href')).toBe('/people/roles/new')
    expect(s.wrapper.text()).toContain("Setting up the workspace is never a role's: it comes only with the Administrator checkbox.")
    expect(s.wrapper.get('ul[aria-label="Roles"] a[href="/people/roles/r2"]').text()).toContain('Worker')
  })

  it('shows a role’s boxes in the host’s groups, the rest under its service, never a setup or chart box', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/roles/r1' })
    const titles = wrapper.findAll('details > summary > span').map((s) => s.text())
    expect(titles).toEqual(['Orders', 'Notes', 'Stock service', 'Restricted fields'])
    expect(wrapper.find('[data-box="orders/setup/kinds:manage"]').exists()).toBe(false)
    expect(wrapper.find('[data-box="oversight/order:view"]').exists()).toBe(false)
    expect(wrapper.find('[data-box="orders/order:viewField"]').exists()).toBe(false)
    expect(wrapper.get('[data-box="orders/order:viewField@price.2"]').text()).toContain('See «Price»')
    // A retired box stays in sight on the role that still holds it.
    expect(wrapper.get('[data-box="orders/order:archive"]').text()).toContain('no longer given')
    expect(wrapper.get('details').text()).toContain('2 of 3 ticked')
    expect(wrapper.text()).toContain("Setting up the workspace is never a role's: it comes only with the Administrator checkbox.")
  })

  it('is a page of its own: its name, what it says it is, how many boxes, a way back to the list', async () => {
    stub()
    const s = await render({ url: '/people/roles/r2' })
    expect(s.wrapper.get('h2').text()).toBe('Worker')
    expect(norm(s.wrapper.text())).toContain('Shipped with every workspace: rename it and change its boxes; it cannot be deleted · 1 of 5 boxes')
    expect((s.wrapper.get('#role-for').element as HTMLInputElement).value).toBe('Does the work')
    expect(s.wrapper.get('a[href="/people/roles"]').text()).toContain('Roles')
    await go(s, '/people/roles/r1')
    expect(norm(s.wrapper.text())).toContain('Made in this workspace · 3 of 6 boxes')
  })

  it('offers Delete on a role made here, never on a shipped one, and Save and Cancel only to what changed', async () => {
    stub()
    const s = await render({ url: '/people/roles/r2' })
    expect(s.wrapper.find('[data-act="delete-role"]').exists()).toBe(false)
    expect(s.wrapper.get('[data-act="save-role"]').attributes('disabled')).toBeDefined()
    expect(s.wrapper.get('[data-act="cancel-role"]').attributes('disabled')).toBeDefined()
    await s.wrapper.get('#role-for').setValue('Does more')
    expect(s.wrapper.get('[data-act="save-role"]').attributes('disabled')).toBeUndefined()
    expect(s.wrapper.get('[data-act="cancel-role"]').attributes('disabled')).toBeUndefined()
    await s.wrapper.get('[data-act="cancel-role"]').trigger('click')
    await settle(s.wrapper)
    expect((s.wrapper.get('#role-for').element as HTMLInputElement).value).toBe('Does the work')
    await go(s, '/people/roles/r1')
    expect(s.wrapper.find('[data-act="delete-role"]').exists()).toBe(true)
  })

  it('counts what is not saved yet: each box, and the name with what it is for', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/roles/r2' })
    expect(wrapper.find('[data-note="unsaved"]').exists()).toBe(false)
    await wrapper.get('[data-box="orders/order:create"] input').setValue(true)
    await settle(wrapper)
    expect(norm(wrapper.get('[data-note="unsaved"]').text())).toBe('● 1 change not saved yet. Nothing changes for anyone until you press Save.')
    await wrapper.get('#role-name').setValue('Hand')
    await wrapper.get('#role-for').setValue('Does more')
    await settle(wrapper)
    expect(norm(wrapper.get('[data-note="unsaved"]').text())).toContain('● 2 changes not saved yet.')
  })

  it('says what a field box hands out before Save, by what else the role holds', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/roles/r2' })
    expect(wrapper.find('[data-guard]').exists()).toBe(false)
    await wrapper.get('[data-box="orders/order:viewField@price.2"] input').setValue(true)
    await settle(wrapper)
    expect(wrapper.get('[data-guard]').text()).toBe('Everyone with this role will see every «Price».')
    await wrapper.get('[data-box="orders/order:view"] input').setValue(false)
    await settle(wrapper)
    expect(wrapper.get('[data-guard]').text()).toBe('Everyone with this role will see their own «Price».')
  })

  it('saves the whole set, what it is for with it: what is shown as ticked, what is not shown kept, an old field box dropped', async () => {
    stub({ [`PUT ${T}/roles/r1/permissions`]: { status: 200, body: {} } })
    const { wrapper } = await render({ url: '/people/roles/r1' })
    await wrapper.get('[data-box="stock/shelf:view"] input').setValue(false)
    await settle(wrapper)
    await wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([
      { method: 'PUT', url: `${T}/roles/r1/permissions`, body: { permissions: ['orders/order:archive', 'orders/order:view', 'other/thing:do'] } },
    ])
    expect(wrapper.get('[data-said="said"]').text()).toBe('The role was saved.')
    // Only the roles are read again: the name did not change.
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([1, 2, 1])
  })

  it('sends what it is for with the name when either changes, and reads the people again only when the name did', async () => {
    stub({ [`PUT ${T}/roles/r2`]: { status: 200, body: {} } })
    const { wrapper } = await render({ url: '/people/roles/r2' })
    await wrapper.get('#role-for').setValue('Does more')
    await wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([{ method: 'PUT', url: `${T}/roles/r2`, body: { name: 'Worker', description: 'Does more' } }])
    expect([reads('/access'), reads('/roles')]).toEqual([1, 2])

    await wrapper.get('#role-name').setValue('Hand')
    await wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(wrapper)
    expect(writes()[1]).toEqual({ method: 'PUT', url: `${T}/roles/r2`, body: { name: 'Hand', description: 'Does more' } })
    expect([reads('/access'), reads('/roles')]).toEqual([2, 3])
  })

  it('keeps every field box it cannot judge when the restricted fields could not be read', async () => {
    stub({ [`PUT ${T}/roles/r1/permissions`]: { status: 200, body: {} } })
    const options = hostOptions()
    options.roles!.fields = async () => Promise.reject(new Error('down'))
    const { wrapper } = await render({ url: '/people/roles/r1', options })
    expect(wrapper.find('[data-note="fields-unread"]').exists()).toBe(true)
    await wrapper.get('[data-box="stock/shelf:view"] input').setValue(false)
    await settle(wrapper)
    await wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(wrapper)
    expect((writes()[0]!.body as { permissions: string[] }).permissions).toContain('orders/order:viewField@price.1')
  })

  it('makes a new role with what it is for, gives it its boxes, and opens its page', async () => {
    const made = { id: 'r9', name: 'Packer', description: 'Packs parcels', permissions: ['orders/order:view'] }
    stub({
      // The list read once more after the act holds the new role.
      [`GET ${T}/roles`]: [
        { status: 200, body: { roles: roles() } },
        { status: 200, body: { roles: [...roles(), made] } },
      ],
      [`POST ${T}/roles`]: { status: 200, body: { id: 'r9', name: 'Packer' } },
      [`PUT ${T}/roles/r9/permissions`]: { status: 200, body: {} },
    })
    const s = await render({ url: '/people/roles/new' })
    expect(s.wrapper.get('h2').text()).toBe('New role')
    expect(s.wrapper.find('[data-act="delete-role"]').exists()).toBe(false)
    await s.wrapper.get('#role-name').setValue('Packer')
    await s.wrapper.get('#role-for').setValue('Packs parcels')
    await s.wrapper.get('[data-box="orders/order:view"] input').setValue(true)
    await settle(s.wrapper)
    await s.wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(s.wrapper)
    expect(writes().map((c) => [c.method, c.url, c.body])).toEqual([
      ['POST', `${T}/roles`, { name: 'Packer', description: 'Packs parcels' }],
      ['PUT', `${T}/roles/r9/permissions`, { permissions: ['orders/order:view'] }],
    ])
    expect(s.router.currentRoute.value.path).toBe('/people/roles/r9')
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('The role was saved.')
  })

  it('words a taken name, a held role and a role a service keeps by the act', async () => {
    stub({
      [`PUT ${T}/roles/r1`]: { status: 409, body: { code: 'err:request:conflict' } },
      [`DELETE ${T}/roles/r1`]: { status: 409, body: { code: 'err:request:conflict' } },
      [`DELETE ${T}/roles/r3`]: { status: 409, body: { code: 'err:request:conflict' } },
    })
    const s = await render({ url: '/people/roles/r1' })
    await s.wrapper.get('#role-name').setValue('Worker')
    await s.wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe('Another role is already called «Worker».')
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe('«Picker» is held by 1 person. Take it from them first.')
    // The name typed was refused, so it is still unsaved: it is given up before another role is opened.
    await s.wrapper.get('[data-act="cancel-role"]').trigger('click')
    await go(s, '/people/roles/r3')
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe('«Noliktavas pārzinis» is still placed by a service on things it keeps. Move those places to another role first.')
  })

  it('says a refused delete in the setting’s own sentence when a setting holds the role', async () => {
    stub({ [`DELETE ${T}/roles/r3`]: { status: 409, body: { code: 'err:request:conflict' } } })
    const options = hostOptions([creator({ read: vi.fn(async () => 'r3') })])
    const s = await render({ url: '/people/roles/r3', options })
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe('The creator becomes its «Noliktavas pārzinis». Choose another role for the creator first.')
  })

  // The register answers the same conflict for a role a service keeps and for a role
  // the workspace came with. The roles are read again, and one that now carries its
  // mark is said to be shipped — which no setting can change, so the setting's own
  // sentence is not used.
  it.each([
    ['en', '«Noliktavas pārzinis» came with the workspace and is never deleted. Rename it, or change what it holds.'],
    ['lv', 'Loma «Noliktavas pārzinis» nāca līdzi darbvietai un netiek dzēsta. Pārdēvējiet to vai mainiet, ko tā ietver.'],
  ])('in %s, says a role the workspace came with is shipped when its delete is refused and the roles read again say so', async (locale, said) => {
    const shipped = roles().map((r) => (r.id === 'r3' ? { ...r, seed: 'storekeeper' } : r))
    stub({
      [`GET ${T}/roles`]: [
        { status: 200, body: { roles: roles() } },
        { status: 200, body: { roles: shipped } },
      ],
      [`DELETE ${T}/roles/r3`]: { status: 409, body: { code: 'err:request:conflict' } },
    })
    const options = hostOptions([creator({ read: vi.fn(async () => 'r3') })])
    const s = await render({ url: '/people/roles/r3', options, locale })
    expect(reads('/roles')).toBe(1)
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe(said)
    expect(reads('/roles')).toBe(2)
    // The page now knows the role shipped, so it offers no Delete.
    expect(s.wrapper.find('[data-act="delete-role"]').exists()).toBe(false)
  })

  it('keeps saying a role is still placed when the roles read again do not mark it as shipped', async () => {
    stub({ [`DELETE ${T}/roles/r3`]: { status: 409, body: { code: 'err:request:conflict' } } })
    const s = await render({ url: '/people/roles/r3' })
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(reads('/roles')).toBe(2)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe('«Noliktavas pārzinis» is still placed by a service on things it keeps. Move those places to another role first.')
    expect(s.wrapper.find('[data-act="delete-role"]').exists()).toBe(true)
  })

  it('deletes a role and goes back to the list, which says so', async () => {
    stub({ [`DELETE ${T}/roles/r3`]: { status: 200, body: {} } })
    const s = await render({ url: '/people/roles/r3' })
    await s.wrapper.get('[data-act="delete-role"]').trigger('click')
    await settle(s.wrapper)
    expect(s.router.currentRoute.value.path).toBe('/people/roles')
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('The role was deleted.')
    expect([reads('/access'), reads('/roles')]).toEqual([1, 2])
  })

  // The register refuses a name that would read like another role's in a language
  // the app speaks; the sentence names that role and the language, in the reader's.
  it.each([
    ['en', 'Strādnieks', '«Strādnieks» is how the role «Worker» reads in Latvian.'],
    ['lv', 'Strādnieks', 'Loma «Worker» latviski jau saucas «Strādnieks».'],
    ['en', 'Storekeeper', '«Storekeeper» is how the role «Noliktavas pārzinis» reads in English.'],
    ['lv', 'Storekeeper', 'Loma «Noliktavas pārzinis» angliski jau saucas «Storekeeper».'],
  ])('in %s, names the role that «%s» already reads as', async (locale, name, said) => {
    stub({ [`POST ${T}/roles`]: { status: 409, body: { code: 'err:membership:conflict' } } })
    const { wrapper } = await render({ url: '/people/roles/new', locale })
    await wrapper.get('#role-name').setValue(name)
    await wrapper.get('[data-act="save-role"]').trigger('click')
    await settle(wrapper)
    expect(writes().map((c) => [c.method, c.url, c.body])).toEqual([['POST', `${T}/roles`, { name, description: '' }]])
    expect(wrapper.get('[data-said="refused"]').text()).toBe(said)
  })
})

describe('People & access › the host’s settings on Roles', () => {
  it('reads each setting when Roles opens, once, and draws its word and note with the role it holds', async () => {
    stub()
    const setting = creator()
    const s = await render({ url: '/people/roles', options: hostOptions([setting]) })
    const card = s.wrapper.get('[data-setting="creatorRole"]')
    expect(card.text()).toContain('The creator becomes its')
    expect(card.text()).toContain('Whoever makes one is placed with this role.')
    expect((card.get('select').element as HTMLSelectElement).value).toBe('r2')
    expect(card.findAll('option').map((o) => o.text())).toContain('Noliktavas pārzinis')
    await go(s, '/people/roles/r1')
    await go(s, '/people/roles')
    expect(setting.read).toHaveBeenCalledTimes(1)
  })

  it('writes the choice at once, says the host’s sentence, and reads nothing else', async () => {
    stub()
    const setting = creator()
    const s = await render({ url: '/people/roles', options: hostOptions([setting]) })
    await s.wrapper.get('[data-setting="creatorRole"] select').setValue('r3')
    await settle(s.wrapper)
    expect(setting.write).toHaveBeenCalledWith('r3')
    expect(s.wrapper.get('[data-setting="creatorRole"] [data-said="said"]').text()).toBe('Saved: the creator becomes its «Noliktavas pārzinis».')
    expect(writes()).toEqual([])
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([1, 1, 1])
  })

  it.each([
    [new ApiError(403, 'err:membership:notMember', 'no'), 'You are no longer an administrator of this workspace, so nothing was changed. Sign in again to see what is yours.'],
    [new ApiError(503, '', 'down'), 'The admin service did not answer, so nothing was changed. Try again.'],
    [new ApiError(409, 'err:request:conflict', 'That role is gone.'), 'That was not done: That role is gone.'],
    [new SyntaxError('Unexpected token < in JSON'), 'That was not done: the answer could not be read. Try again.'],
  ])('says a refused change in words', async (refusal, said) => {
    stub()
    const setting = creator({ write: vi.fn(async () => Promise.reject(refusal)) })
    const s = await render({ url: '/people/roles', options: hostOptions([setting]) })
    await s.wrapper.get('[data-setting="creatorRole"] select').setValue('r3')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-setting="creatorRole"] [data-said="refused"]').text()).toBe(said)
    // The choice stays on what the setting still holds.
    expect((s.wrapper.get('[data-setting="creatorRole"] select').element as HTMLSelectElement).value).toBe('r2')
  })

  it('says the host’s own sentence, with the role’s name, when the setting’s owner refuses the role', async () => {
    stub()
    const setting = creator({ refused: 'host.setting.refused', write: vi.fn(async () => Promise.reject(new ApiError(400, 'err:request:invalid', 'unknown role'))) })
    const s = await render({ url: '/people/roles', options: hostOptions([setting]) })
    await s.wrapper.get('[data-setting="creatorRole"] select').setValue('r3')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-setting="creatorRole"] [data-said="refused"]').text()).toBe('«Noliktavas pārzinis» could not be chosen: the host does not know it yet.')
  })

  it('says a setting that could not be read, and offers no choice', async () => {
    stub()
    const setting = creator({ read: vi.fn(async () => Promise.reject(new Error('down'))) })
    const { wrapper } = await render({ url: '/people/roles', options: hostOptions([setting]) })
    expect(wrapper.get('[data-note="setting-unread"]').text()).toBe('This could not be read just now, so it cannot be changed here.')
    expect(wrapper.find('[data-setting="creatorRole"] select').exists()).toBe(false)
  })

  it('draws no setting when the host gives none', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/roles' })
    expect(wrapper.find('[data-setting]').exists()).toBe(false)
  })
})

describe('People & access › User types', () => {
  it('says a box no service declares in words, never by its name as it travels', async () => {
    const types = userTypes()
    types[2]!.permissions = ['ghost/thing:do']
    stub({ [`GET ${T}/user-types`]: { status: 200, body: { userTypes: types } } })
    const { wrapper } = await render({ url: '/people/user-types' })
    const row = wrapper.findAll('ul[aria-label="User types"] > li')[2]!.text()
    expect(row).toContain('a box no service declares')
    expect(wrapper.text()).not.toContain('ghost/thing:do')
  })

  it('lists each user type with what it holds and its flags, and no column of how many hold it', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/user-types' })
    const rows = wrapper.findAll('ul[aria-label="User types"] > li').map((r) => r.text())
    expect(rows).toHaveLength(4)
    for (const [row, pieces] of [
      [rows[0]!, ['Member', 'Everyone who joins.', 'nothing', 'new people get this']],
      [rows[1]!, ['Clerk', 'Register an order', 'your corporate login gives this']],
      [rows[2]!, ['Floor', 'nothing']],
      [rows[3]!, ['Lead', 'nothing', 'the chart gives it: Lead position']],
    ] as [string, string[]][]) {
      for (const piece of pieces) expect(row).toContain(piece)
    }
    expect(rows[2]).not.toContain('the chart gives it')
    const card = wrapper.get('ul[aria-label="User types"]').element.parentElement!.textContent!
    expect(card).toContain('What it holds')
    expect(card).not.toContain('People')
    // The count the register sends beside each is shown nowhere.
    expect(wrapper.text()).not.toContain('77')
    expect(wrapper.text()).not.toContain('99')
    expect(wrapper.get('a[data-act="add-type"]').attributes('href')).toBe('/people/user-types/new')
    expect(wrapper.get('ul[aria-label="User types"] a[href="/people/user-types/t-clerk"]').text()).toContain('Clerk')
  })

  it('opens a user type as a page of its own, with the chart’s positions that give it', async () => {
    stub()
    const { wrapper } = await render({ url: '/people/user-types/t-lead' })
    expect(wrapper.get('h2').text()).toBe('Lead')
    expect(wrapper.get('[data-note="chart-gives"]').text()).toBe('The chart of authority gives it through: Lead position')
    expect(wrapper.get('a[href="/people/user-types"]').text()).toContain('User types')
  })

  it('has Delete inside the page, never on the workspace’s default and never on a new one', async () => {
    stub()
    const s = await render({ url: '/people/user-types/t-clerk' })
    expect(s.wrapper.find('[data-act="delete-type"]').exists()).toBe(true)
    await go(s, '/people/user-types/t-member')
    expect(s.wrapper.find('[data-act="delete-type"]').exists()).toBe(false)
    expect(s.wrapper.get('[data-note="default"]').text()).toBe('New people get this, on every way in, so it stays: it cannot be deleted.')
    await go(s, '/people/user-types/new')
    expect(s.wrapper.get('h2').text()).toBe('New user type')
    expect(s.wrapper.find('[data-act="delete-type"]').exists()).toBe(false)
  })

  // How many hold a user type is counted from the people read, never from the register's own count.
  it.each([
    ['t-clerk', 'People arriving through your corporate login get «Clerk». Choose another first.'],
    ['t-floor', '«Floor» is held by 1 person. Give them another user type first.'],
    ['t-lead', 'A position in the chart of authority gives «Lead». Change that position first.'],
  ])('says why %s cannot be deleted', async (id, said) => {
    stub({ [`DELETE ${T}/user-types/${id}`]: { status: 409, body: { code: 'err:request:conflict' } } })
    const s = await render({ url: `/people/user-types/${id}` })
    await s.wrapper.get('[data-act="delete-type"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-said="refused"]').text()).toBe(said)
    expect(s.router.currentRoute.value.path).toBe(`/people/user-types/${id}`)
  })

  it('deletes a user type, goes back to the list, and reads only the user types again', async () => {
    stub({ [`DELETE ${T}/user-types/t-lead`]: { status: 200, body: {} } })
    const s = await render({ url: '/people/user-types/t-lead' })
    await s.wrapper.get('[data-act="delete-type"]').trigger('click')
    await settle(s.wrapper)
    expect(writes()).toEqual([{ method: 'DELETE', url: `${T}/user-types/t-lead`, body: undefined }])
    expect(s.router.currentRoute.value.path).toBe('/people/user-types')
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('The user type was deleted.')
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([1, 1, 2])
  })

  it.each([
    ['en', '«Dalībnieks» is how the user type «Member» reads in Latvian.'],
    ['lv', 'Lietotāja veids «Member» latviski jau saucas «Dalībnieks».'],
  ])('in %s, names the user type a refused name already reads as', async (locale, said) => {
    stub({ [`POST ${T}/user-types`]: { status: 409, body: { code: 'err:membership:conflict' } } })
    const { wrapper } = await render({ url: '/people/user-types/new', locale })
    await wrapper.get('#type-name').setValue('Dalībnieks')
    await wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(wrapper)
    expect(wrapper.get('[data-said="refused"]').text()).toBe(said)
  })

  it('adds a user type holding workspace-wide boxes only, and opens its page', async () => {
    const made = { id: 't-new', name: 'Office', description: '', permissions: ['orders/order:create'], corporateLoginDefault: false, workspaceDefault: false }
    stub({
      [`GET ${T}/user-types`]: [
        { status: 200, body: { userTypes: userTypes() } },
        { status: 200, body: { userTypes: [...userTypes(), made] } },
      ],
      [`POST ${T}/user-types`]: { status: 200, body: { id: 't-new' } },
    })
    const s = await render({ url: '/people/user-types/new' })
    expect(s.wrapper.findAll('[data-box]').map((b) => b.attributes('data-box'))).toEqual(['orders/order:create'])
    await s.wrapper.get('#type-name').setValue('Office')
    await s.wrapper.get('[data-box="orders/order:create"] input').setValue(true)
    await settle(s.wrapper)
    await s.wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(s.wrapper)
    expect(writes()).toEqual([
      { method: 'POST', url: `${T}/user-types`, body: { name: 'Office', description: '', permissions: ['orders/order:create'] } },
    ])
    expect(s.router.currentRoute.value.path).toBe('/people/user-types/t-new')
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('The user type was saved.')
    expect([reads('/access'), reads('/user-types')]).toEqual([1, 2])
  })

  it('changes a user type, and reads the people again only when its name changed', async () => {
    stub({ [`PUT ${T}/user-types/t-floor`]: { status: 200, body: {} } })
    const { wrapper } = await render({ url: '/people/user-types/t-floor' })
    await wrapper.get('#type-for').setValue('People on the floor')
    await wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(wrapper)
    expect(writes()[0]).toMatchObject({ method: 'PUT', url: `${T}/user-types/t-floor`, body: { name: 'Floor', description: 'People on the floor', permissions: [] } })
    expect([reads('/access'), reads('/user-types')]).toEqual([1, 2])
    await wrapper.get('#type-name').setValue('Shop floor')
    await wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(wrapper)
    expect([reads('/access'), reads('/user-types')]).toEqual([2, 3])
  })

  it('sets what the corporate login gives, and reads only the user types again', async () => {
    stub({ [`PUT ${T}/corporate-login-default`]: { status: 200, body: {} } })
    const { wrapper } = await render({ url: '/people/user-types' })
    await wrapper.get('#corporate-login').setValue('t-floor')
    await settle(wrapper)
    expect(writes()).toEqual([{ method: 'PUT', url: `${T}/corporate-login-default`, body: { userTypeId: 't-floor' } }])
    expect(wrapper.get('[data-said="said"]').text()).toBe('Saved: people arriving through the corporate login get this from now on.')
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([1, 1, 2])
  })
})

describe('People & access › leaving a user type with changes not saved', () => {
  const asked = (w: W) => w.find('[data-ask="leave"]')
  const answer = async (s: Shown, words: string) => {
    await asked(s.wrapper)
      .findAll('button')
      .find((b) => norm(b.text()) === words)!
      .trigger('click')
    await settle(s.wrapper)
  }
  const path = (s: Shown) => s.router.currentRoute.value.path
  const nameOf = (w: W) => (w.get('#type-name').element as HTMLInputElement).value
  const renamed = async () => {
    const s = await render({ url: '/people/user-types/t-floor' })
    await s.wrapper.get('#type-name').setValue('Shop floor')

    return s
  }
  const follow = async (s: Shown, selector: string) => {
    await s.wrapper.get(selector).trigger('click', { button: 0 })
    await settle(s.wrapper)
  }
  const cancelLink = '[data-type-form] div.flex a[href="/people/user-types"]'

  it.each([
    ['Cancel', cancelLink],
    ['Back', '[data-type-form] header a[href="/people/user-types"]'],
  ])('%s asks first; staying keeps what was typed, leaving drops it', async (_way, link) => {
    stub()
    const s = await renamed()
    await follow(s, link)
    expect(norm(asked(s.wrapper).text())).toContain('The changes to this user type are not saved. Leave?')
    expect(path(s)).toBe('/people/user-types/t-floor')
    await answer(s, 'Stay')
    expect(asked(s.wrapper).exists()).toBe(false)
    expect(nameOf(s.wrapper)).toBe('Shop floor')
    await follow(s, link)
    await answer(s, 'Leave without saving')
    expect(path(s)).toBe('/people/user-types')
    await go(s, '/people/user-types/t-floor')
    expect(nameOf(s.wrapper)).toBe('Floor')
    expect(writes()).toEqual([])
  })

  it('a tab and the browser’s back ask too', async () => {
    stub()
    const s = await render({ url: '/people/user-types' })
    await go(s, '/people/user-types/t-floor')
    await s.wrapper.get('#type-for').setValue('People on the floor')
    await s.wrapper.get('[role="tab"]:nth-child(1)').trigger('click')
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(true)
    await answer(s, 'Stay')
    s.router.back()
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(true)
    expect(path(s)).toBe('/people/user-types/t-floor')
    await answer(s, 'Leave without saving')
    expect(path(s)).toBe('/people/user-types')
  })

  it('a ticked box alone is a change, and so is a name typed for a new user type', async () => {
    stub()
    const s = await render({ url: '/people/user-types/t-floor' })
    await s.wrapper.get('[data-box="orders/order:create"] input').setValue(true)
    await go(s, '/people/user-types/t-lead')
    expect(path(s)).toBe('/people/user-types/t-floor')
    await answer(s, 'Leave without saving')
    await go(s, '/people/user-types/new')
    await s.wrapper.get('#type-name').setValue('Office')
    await go(s, '/people/user-types')
    expect(asked(s.wrapper).exists()).toBe(true)
    expect(path(s)).toBe('/people/user-types/new')
  })

  it('asks nothing with nothing changed, or with a change undone', async () => {
    stub()
    const s = await render({ url: '/people/user-types/new' })
    await go(s, '/people/user-types/t-clerk')
    expect(path(s)).toBe('/people/user-types/t-clerk')
    await s.wrapper.get('[data-box="orders/order:create"] input').setValue(false)
    await s.wrapper.get('[data-box="orders/order:create"] input').setValue(true)
    await s.wrapper.get('#type-name').setValue('Clerk ')
    await follow(s, cancelLink)
    expect(path(s)).toBe('/people/user-types')
  })

  it('asks nothing after a save, of a change or of a new one', async () => {
    const made = { id: 't-new', name: 'Office', description: '', permissions: [], corporateLoginDefault: false, workspaceDefault: false }
    const after = userTypes().map((u) => (u.id === 't-floor' ? { ...u, name: 'Shop floor' } : u))
    stub({
      [`GET ${T}/user-types`]: [
        { status: 200, body: { userTypes: userTypes() } },
        { status: 200, body: { userTypes: after } },
        { status: 200, body: { userTypes: [...after, made] } },
      ],
      [`PUT ${T}/user-types/t-floor`]: { status: 200, body: {} },
      [`POST ${T}/user-types`]: { status: 200, body: { id: 't-new' } },
    })
    const s = await renamed()
    await s.wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(s.wrapper)
    await go(s, '/people/user-types/new')
    expect(path(s)).toBe('/people/user-types/new')
    await s.wrapper.get('#type-name').setValue('Office')
    await s.wrapper.get('[data-act="save-type"]').trigger('click')
    await settle(s.wrapper)
    expect(path(s)).toBe('/people/user-types/t-new')
    expect(asked(s.wrapper).exists()).toBe(false)
  })

  it('asks nothing of a user type just deleted, also when the list could not be read again', async () => {
    stub({
      [`GET ${T}/user-types`]: [{ status: 200, body: { userTypes: userTypes() } }, { status: 500, body: {} }],
      [`DELETE ${T}/user-types/t-floor`]: { status: 200, body: {} },
    })
    const s = await renamed()
    await s.wrapper.get('[data-act="delete-type"]').trigger('click')
    await settle(s.wrapper)
    expect(asked(s.wrapper).exists()).toBe(false)
    expect(path(s)).toBe('/people/user-types')
  })
})

// A personal code is built here from parts, so no source line holds one whole.
const digits = Array.from({ length: 11 }, (_, i) => String((i * 7 + 3) % 10)).join('')
const shownCode = `${digits.slice(0, 6)}-${digits.slice(6)}`
/** The code in either spelling, with or without the hyphen it is shown with. */
const anySpelling = new RegExp(`${digits.slice(0, 6)}-?${digits.slice(6)}`)

/** People by how they sign in: an email, a personal code (invited, with a note), a long one, none, and nothing said. */
/** Everything a storage holds, values included: spreading a Storage does not list what it holds. */
const stored = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, i) => `${storage.key(i)}=${storage.getItem(storage.key(i)!)}`).join(' ')

const signers = (): Record<string, unknown>[] => [
  member({ id: 'e1', subjectKey: 'sub:E', displayName: 'Ella Email', lastSignedInOn: dayAgo(0), signIn: { signsIn: true, email: 'ella@mail.example' }, note: '' }),
  member({
    id: 'c1',
    subjectKey: 'sub:C',
    displayName: 'Karl Card',
    lastSignedInOn: dayAgo(0),
    signIn: { signsIn: true, country: 'LV', length: 12 },
    note: 'Not him.\nDo not give this one access.',
  }),
  // Invited and not yet signed in: the register sends the mask of the code and nothing else.
  member({ id: 'i1', subjectKey: 'sub:V', displayName: 'Ivo Invited', status: 'invited', signIn: { country: 'LV', length: 12 }, note: '' }),
  member({ id: 'c2', subjectKey: 'sub:L', displayName: 'Long Code', lastSignedInOn: dayAgo(0), signIn: { signsIn: true, country: 'EE', length: 40 }, note: '' }),
  member({
    id: 'n1',
    subjectKey: 'sub:N',
    displayName: 'Nina None',
    lastSignedInOn: dayAgo(2),
    signIn: { signsIn: false },
    note: 'Left over from the first import, nobody signs in as this one',
  }),
  member({ id: 's1', subjectKey: 'sub:S', displayName: 'Sam Silent', lastSignedInOn: dayAgo(0), signIn: { signsIn: true }, note: '' }),
]

describe('People & access › how people sign in, and what is noted about them', () => {
  const shownIn = (wrapper: W) => wrapper.get('[data-way="code"]').text()

  it('says on each row what names the person: the email, the personal code masked, or that nothing signs in as them', async () => {
    stub({}, signers())
    const { wrapper } = await render()
    expect(norm(rowOf(wrapper, 'Ella Email').text())).toContain('ella@mail.example')
    expect(norm(rowOf(wrapper, 'Karl Card').text())).toContain(`personal code · LV ${'•'.repeat(12)}`)
    expect(norm(rowOf(wrapper, 'Nina None').text())).toContain('no sign-in behind them')
    // A person the register says only signs in has nothing to say, and nothing is invented.
    const silent = norm(rowOf(wrapper, 'Sam Silent').text())
    expect(silent).not.toContain('personal code')
    expect(silent).not.toContain('no sign-in')
    expect(silent).not.toContain('@')
  })

  it('draws one bullet for each character of the code, never more than sixteen', async () => {
    stub({}, signers())
    const { wrapper } = await render()
    const row = norm(rowOf(wrapper, 'Long Code').text())
    expect(row).toContain(`personal code · EE ${'•'.repeat(16)}`)
    expect(row).not.toContain('•'.repeat(17))
  })

  it('shows the first words of a note beside the way, cut with an ellipsis, a line break read as a space', async () => {
    stub({}, signers())
    const { wrapper } = await render()
    expect(norm(rowOf(wrapper, 'Nina None').text())).toContain('no sign-in behind them · Left over from the first import, n…')
    expect(norm(rowOf(wrapper, 'Karl Card').text())).toContain(`${'•'.repeat(12)} · Not him. Do not give this one acce…`)
    // A person with no note has no note after the way.
    expect(norm(rowOf(wrapper, 'Ella Email').text())).not.toContain(' · ')
  })

  it('says once, above the list, that how people sign in could not be read, and draws no way for anyone', async () => {
    const unread = signers().map(({ signIn: _gone, ...rest }) => rest)
    stub({ [`GET ${T}/access`]: { status: 200, body: { members: unread, signInRead: false } } })
    const { wrapper } = await render()
    expect(wrapper.findAll('[data-note="sign-in-unread"]')).toHaveLength(1)
    expect(wrapper.get('[data-note="sign-in-unread"]').text()).toBe('How each person signs in could not be read just now, so it is not shown here.')
    expect(norm(rowOf(wrapper, 'Ella Email').text())).not.toContain('ella@mail.example')

    stub({ [`GET ${T}/access`]: { status: 200, body: { members: signers(), signInRead: true } } })
    const read = await render()
    expect(read.wrapper.find('[data-note="sign-in-unread"]').exists()).toBe(false)
  })

  it('opens a person with their email, or their code masked and shown only on a press, recorded by the audit', async () => {
    stub({ [`POST ${T}/users/c1/identity-code`]: { status: 200, body: { code: shownCode, country: 'LV' } } }, signers())
    const email = await render({ url: '/people/users/e1' })
    expect(email.wrapper.get('[data-way="email"]').text()).toBe('ella@mail.example')
    expect(email.wrapper.get('[data-block="way"]').text()).toContain('Email')
    expect(email.wrapper.find('[data-act="reveal-code"]').exists()).toBe(false)

    const s = await render({ url: '/people/users/c1' })
    const block = s.wrapper.get('[data-block="way"]')
    expect(block.text()).toContain('Personal code · Latvia')
    expect(shownIn(s.wrapper)).toBe('•'.repeat(12))
    expect(s.wrapper.get('[data-act="reveal-code"]').text()).toBe('Show personal code')
    expect(block.text()).toContain('Showing it is recorded by the access audit service.')
    // Nothing was asked for the code until it was pressed.
    expect(writes()).toEqual([])

    await s.wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(s.wrapper)
    expect(writes()).toEqual([{ method: 'POST', url: `${T}/users/c1/identity-code`, body: undefined }])
    expect(shownIn(s.wrapper)).toBe(shownCode)
    expect(s.wrapper.get('[data-act="reveal-code"]').text()).toBe('Hide')
    expect(s.wrapper.get('[data-block="way"]').text()).toContain('Showing it is recorded by the access audit service.')

    await s.wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(s.wrapper)
    expect(shownIn(s.wrapper)).toBe('•'.repeat(12))
    expect(s.wrapper.text()).not.toContain(shownCode)
    expect(writes()).toHaveLength(1)
  })

  it('forgets a shown code when another person opens and when the person closes, and keeps it nowhere else', async () => {
    stub({ [`POST ${T}/users/c1/identity-code`]: { status: 200, body: { code: shownCode, country: 'LV' } } }, signers())
    const s = await render({ url: '/people/users/c1' })
    await s.wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(s.wrapper)
    expect(shownIn(s.wrapper)).toBe(shownCode)

    // While it is shown it is in the panel and in no store, no storage and no address.
    const store = usePeople(s.pinia)
    expect(JSON.stringify(store.$state)).not.toMatch(anySpelling)
    expect(JSON.stringify(store.said)).not.toMatch(anySpelling)
    expect(stored(localStorage)).not.toMatch(anySpelling)
    expect(stored(sessionStorage)).not.toMatch(anySpelling)
    expect(s.router.currentRoute.value.fullPath).not.toMatch(anySpelling)

    await go(s, '/people/users/c2')
    expect(s.wrapper.get('[data-way="code"]').text()).toBe('•'.repeat(16))
    expect(s.wrapper.text()).not.toContain(shownCode)
    await go(s, '/people/users/c1')
    expect(shownIn(s.wrapper)).toBe('•'.repeat(12))

    await s.wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(s.wrapper)
    expect(shownIn(s.wrapper)).toBe(shownCode)
    await go(s, '/people/roles')
    await go(s, '/people/users/c1')
    expect(shownIn(s.wrapper)).toBe('•'.repeat(12))
    expect(JSON.stringify(store.$state)).not.toMatch(anySpelling)
    expect(stored(localStorage)).not.toMatch(anySpelling)
  })

  it('shows no code when its showing could not be recorded, and says why in words', async () => {
    stub({ [`POST ${T}/users/c1/identity-code`]: { status: 503, body: { code: 'err:membership:audit_unavailable', detail: 'audit sink down' } } }, signers())
    const { wrapper } = await render({ url: '/people/users/c1' })
    await wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(wrapper)
    expect(wrapper.get('[data-note="code-refused"]').text()).toBe('The personal code is not shown: its showing could not be recorded.')
    expect(wrapper.get('[data-way="code"]').text()).toBe('•'.repeat(12))
    expect(wrapper.get('[data-act="reveal-code"]').text()).toBe('Show personal code')
    expect(wrapper.text()).not.toContain('audit sink down')
  })

  it('says there is no personal code behind a person the register finds none for', async () => {
    stub({ [`POST ${T}/users/c1/identity-code`]: { status: 404, body: { code: 'err:membership:no_identity_code' } } }, signers())
    const { wrapper } = await render({ url: '/people/users/c1' })
    await wrapper.get('[data-act="reveal-code"]').trigger('click')
    await settle(wrapper)
    expect(wrapper.get('[data-note="code-refused"]').text()).toBe('There is no personal code behind this person.')
  })

  it('draws an invited person’s code hidden and offers no way to show it: only an active member has it shown', async () => {
    stub({}, signers())
    const { wrapper } = await render({ url: '/people/users/i1' })
    const block = wrapper.get('[data-block="way"]')
    expect(block.text()).toContain('Personal code · Latvia')
    expect(shownIn(wrapper)).toBe('•'.repeat(12))
    expect(wrapper.find('[data-act="reveal-code"]').exists()).toBe(false)
    expect(block.text()).not.toContain('Showing it is recorded by the access audit service.')
    expect(wrapper.get('[data-panel]').text()).toContain('invited, not signed in here yet')
    expect(norm(rowOf(wrapper, 'Ivo Invited').text())).toContain(`personal code · LV ${'•'.repeat(12)}`)
    expect(writes()).toEqual([])
  })

  it('keeps a person’s own words — the name, the email, the note — apart from the text around them', async () => {
    const tricky = '\u202eanna@evil.example'
    stub({}, [
      ...signers(),
      member({ id: 'm9', subjectKey: 'sub:M', displayName: 'Mika\u202eNew', arrival: true, lastSignedInOn: dayAgo(1), signIn: { signsIn: true, email: tricky }, note: 'see \u202eabove' }),
    ])
    const s = await render()
    const isolated = (el: { findAll: (s: string) => { text: () => string }[] }) => el.findAll('bdi').map((b) => b.text())
    // In the list: the name, the way it signs in and the note's first words, each on its own.
    expect(isolated(rowOf(s.wrapper, 'Ella Email'))).toEqual(['Ella Email', 'ella@mail.example'])
    expect(isolated(rowOf(s.wrapper, 'Mika'))).toEqual(['Mika\u202eNew', tricky, 'see \u202eabove'])
    // A new arrival's chip, and the list by access.
    expect(isolated(s.wrapper.get('[data-block="arrivals"]'))).toContain('Mika\u202eNew')
    await choice(s.wrapper, 'By access').trigger('click')
    await settle(s.wrapper)
    expect(isolated(s.wrapper.get('[data-view="access"]'))).toContain('Mika\u202eNew')
    await choice(s.wrapper, 'People').trigger('click')
    await settle(s.wrapper)
    // On the person: the name, the email and the note decide their own direction.
    await go(s, '/people/users/m9')
    expect(s.wrapper.get('[data-panel] h3').attributes('dir')).toBe('auto')
    expect(s.wrapper.get('[data-way="email"]').attributes('dir')).toBe('auto')
    expect(s.wrapper.get('textarea[data-field="note"]').attributes('dir')).toBe('auto')
  })

  it('says a person with no sign-in behind them has none, and offers no code', async () => {
    stub({}, signers())
    const { wrapper } = await render({ url: '/people/users/n1' })
    const block = wrapper.get('[data-block="way"]')
    expect(block.text()).toContain('No sign-in behind this person')
    expect(block.text()).toContain('Nobody can sign in as them. They were added without one.')
    expect(wrapper.find('[data-act="reveal-code"]').exists()).toBe(false)
    expect(wrapper.get('[data-panel]').text()).toContain('no sign-in behind them')
  })

  it('shows a note, saves it with the person’s own words, says so, and reads the people again', async () => {
    const saved = signers().map((m) => (m.id === 'n1' ? { ...m, note: 'Gone from the list.' } : m))
    stub(
      {
        [`PUT ${T}/users/n1/note`]: { status: 200, body: { userId: 'n1', changed: true } },
        [`GET ${T}/access`]: [
          { status: 200, body: { members: signers(), signInRead: true } },
          { status: 200, body: { members: saved, signInRead: true } },
        ],
      },
      signers(),
    )
    const { wrapper } = await render({ url: '/people/users/n1' })
    const area = wrapper.get('textarea[data-field="note"]')
    expect((area.element as HTMLTextAreaElement).value).toBe('Left over from the first import, nobody signs in as this one')
    expect(area.attributes('maxlength')).toBe('1000')
    expect(area.attributes('placeholder')).toBe('Anything you want to remember about this person')
    expect(wrapper.get('[data-block="note"]').text()).toContain('Written by an administrator and kept on the person.')
    // Nothing changed, nothing to save.
    expect(wrapper.get('[data-act="save-note"]').attributes('disabled')).toBeDefined()

    await area.setValue('Gone from the list.\nSecond line.')
    expect(wrapper.get('[data-act="save-note"]').attributes('disabled')).toBeUndefined()
    await area.setValue('Left over from the first import, nobody signs in as this one')
    expect(wrapper.get('[data-act="save-note"]').attributes('disabled')).toBeDefined()
    await area.setValue('Gone from the list.')
    await wrapper.get('[data-act="save-note"]').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([{ method: 'PUT', url: `${T}/users/n1/note`, body: { note: 'Gone from the list.' } }])
    // Said once, under the note, and not again at the foot of the panel.
    expect(wrapper.findAll('[data-said]')).toHaveLength(1)
    expect(wrapper.get('[data-block="note"] [data-said="said"]').text()).toBe('The note was saved.')
    expect([reads('/access'), reads('/roles'), reads('/user-types')]).toEqual([2, 1, 1])
    expect(wrapper.get('[data-act="save-note"]').attributes('disabled')).toBeDefined()
    expect(norm(rowOf(wrapper, 'Nina None').text())).toContain('Gone from the list.')
  })

  it('sends a line break as it was written, and says in words when the note is refused', async () => {
    stub({ [`PUT ${T}/users/n1/note`]: { status: 422, body: { code: 'err:membership:invalid', detail: 'note too long' } } }, signers())
    const { wrapper } = await render({ url: '/people/users/n1' })
    await wrapper.get('textarea[data-field="note"]').setValue('One\nTwo')
    await wrapper.get('[data-act="save-note"]').trigger('click')
    await settle(wrapper)
    expect(writes()[0]!.body).toEqual({ note: 'One\nTwo' })
    expect(wrapper.get('[data-block="note"] [data-said="refused"]').text()).toBe('The note was not saved: it may be at most 1,000 characters.')
    expect(wrapper.text()).not.toContain('note too long')
    // Editing takes the sentence away.
    await wrapper.get('textarea[data-field="note"]').setValue('One')
    expect(wrapper.find('[data-said]').exists()).toBe(false)
  })

  describe('the contacts printed on documents', () => {
    const printed = { position: 'Estimator', phone: '+371 20 000 001', email: 'nina@mail.example' }
    const withContacts = () => signers().map((m) => (m.id === 'n1' ? { ...m, contacts: printed } : m))
    const field = (wrapper: W, name: string) => wrapper.get(`input[data-field="contact-${name}"]`)
    const saveButton = (wrapper: W) => wrapper.get('[data-act="save-contacts"]')

    it('shows the contacts the register holds, before the note, with its words', async () => {
      stub({}, withContacts())
      const { wrapper } = await render({ url: '/people/users/n1' })
      const block = wrapper.get('[data-block="contacts"]')
      expect((field(wrapper, 'position').element as HTMLInputElement).value).toBe('Estimator')
      expect((field(wrapper, 'phone').element as HTMLInputElement).value).toBe('+371 20 000 001')
      expect((field(wrapper, 'email').element as HTMLInputElement).value).toBe('nina@mail.example')
      expect(block.text()).toContain('Contacts on documents')
      expect(block.text()).toContain('Printed on the documents this person prepares. They can also change them themselves, under “My contacts”.')
      expect(block.element.compareDocumentPosition(wrapper.get('[data-block="note"]').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Nothing changed, nothing to save.
      expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it.each([
      ['no product of it prints them', { name: 'Kalns', entitlements: [], printsContacts: false }],
      ['the coordinator does not say', { name: 'Kalns', entitlements: [] }],
      ['the company could not be read', null],
      ['the answer holds no company', undefined],
    ])('has no contacts block where %s, and the note stays', async (_why, workspace) => {
      stub({}, withContacts())
      const { wrapper } = await render({ url: '/people/users/n1', workspace })
      expect(wrapper.find('[data-block="contacts"]').exists()).toBe(false)
      expect(wrapper.find('[data-block="note"]').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(printed.phone)
    })

    it('shows empty fields for a member whose contacts are not given', async () => {
      stub({}, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      expect((field(wrapper, 'position').element as HTMLInputElement).value).toBe('')
      expect((field(wrapper, 'email').element as HTMLInputElement).value).toBe('')
    })

    it('saves the three, says so once under the block, and reads the people again', async () => {
      const saved = signers().map((m) => (m.id === 'n1' ? { ...m, contacts: { position: 'Lead', phone: '+371 20 000 002', email: 'lead@mail.example' } } : m))
      stub(
        {
          [`PUT ${T}/users/n1/contacts`]: { status: 200, body: { userId: 'n1', changed: true } },
          [`GET ${T}/access`]: [
            { status: 200, body: { members: signers(), signInRead: true } },
            { status: 200, body: { members: saved, signInRead: true } },
          ],
        },
        signers(),
      )
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('Lead')
      await field(wrapper, 'phone').setValue('+371 20 000 002')
      await field(wrapper, 'email').setValue('lead@mail.example')
      expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(writes()).toEqual([
        { method: 'PUT', url: `${T}/users/n1/contacts`, body: { position: 'Lead', phone: '+371 20 000 002', email: 'lead@mail.example' } },
      ])
      expect(wrapper.findAll('[data-said]')).toHaveLength(1)
      expect(wrapper.get('[data-block="contacts"] [data-said="said"]').text()).toBe('The contacts were saved.')
      expect(reads('/access')).toBe(2)
      expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('sends cleared fields as empty text', async () => {
      stub({ [`PUT ${T}/users/n1/contacts`]: { status: 200, body: { userId: 'n1', changed: true } } }, withContacts())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('')
      await field(wrapper, 'phone').setValue('')
      await field(wrapper, 'email').setValue('')
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(writes()[0]!.body).toEqual({ position: '', phone: '', email: '' })
    })

    // The register names the field by its number, as every refusal carries its fields:
    // 1 the position, 2 the phone, 3 the e-mail.
    it.each([
      ['phone', 2, 'invalid', 'The contacts were not saved: a phone may hold only digits and spaces, with one plus sign at the start, and at most 100 characters.'],
      ['email', 3, 'invalid', 'The contacts were not saved: an e-mail must look like name@example.com, at most 100 characters.'],
      ['position', 1, 'too_long', 'The contacts were not saved: the position may be at most 100 characters.'],
      ['position', 1, 'invalid', 'The contacts were not saved: the position holds a character that cannot be seen. Type the position by hand.'],
      ['position', 'position', 'invalid', 'The contacts were not saved: the position holds a character that cannot be seen. Type the position by hand.'],
    ])('says in words which contact the register refused (%s, %s, %s), marks the field, and shows no value', async (name, fieldName, reason, sentence) => {
      stub(
        {
          [`PUT ${T}/users/n1/contacts`]: {
            status: 422,
            body: { code: 'err:membership:invalid', errors: [{ field: fieldName, reason }], detail: 'secret detail' },
          },
        },
        signers(),
      )
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('Lead')
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(wrapper.get('[data-block="contacts"] [data-said="refused"]').text()).toBe(sentence)
      expect(field(wrapper, name).attributes('aria-invalid')).toBe('true')
      expect(wrapper.text()).not.toContain('secret detail')
      // Editing takes the sentence away.
      await field(wrapper, 'position').setValue('Lead 2')
      expect(wrapper.find('[data-said]').exists()).toBe(false)
    })

    it('says a refusal with no field named in general words', async () => {
      stub({ [`PUT ${T}/users/n1/contacts`]: { status: 422, body: { code: 'err:membership:invalid' } } }, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('Lead')
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(wrapper.get('[data-block="contacts"] [data-said="refused"]').text()).toBe('The contacts were not saved: check the fields and try again.')
    })

    it('has no contacts block for a person whose access ended', async () => {
      stub()
      const { wrapper } = await render({ url: '/people/users/m5' })
      expect(wrapper.find('[data-panel]').exists()).toBe(true)
      expect(wrapper.find('[data-block="contacts"]').exists()).toBe(false)
    })

    it('allows 100 characters in a field and refuses 101 before sending, saying so on the field', async () => {
      stub({ [`PUT ${T}/users/n1/contacts`]: { status: 200, body: { userId: 'n1', changed: true } } }, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('a'.repeat(100))
      expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
      expect(wrapper.get('[data-block="contacts"]').text()).not.toContain('At most 100 characters.')
      await field(wrapper, 'position').setValue('a'.repeat(101))
      expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
      expect(wrapper.get('[data-block="contacts"]').text()).toContain('At most 100 characters.')
      expect(field(wrapper, 'position').attributes('aria-invalid')).toBe('true')
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(writes()).toEqual([])
    })

    it('counts characters, not bytes, for the 100', async () => {
      stub({}, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('ā'.repeat(100))
      expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
      await field(wrapper, 'position').setValue('ā'.repeat(101))
      expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it.each([
      ['', true],
      ['+371 20 000 001', true],
      ['20000001', true],
      ['+', false],
      ['++371', false],
      ['371+20', false],
      ['20-000-001', false],
      ['(371) 2000', false],
      ['2000 abc', false],
      ['+371 ' + '1'.repeat(96), false],
    ])('checks a phone of %j before sending: %s', async (value, fine) => {
      stub({}, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'phone').setValue(value)
      expect(field(wrapper, 'phone').attributes('aria-invalid')).toBe(fine ? undefined : 'true')
      // An empty phone is no change from the empty one held; any other fine value can be saved.
      if (value !== '' && fine) expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
      if (!fine) expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it.each([
      ['', true],
      ['a@b.c', true],
      ['nina.n@mail.example', true],
      ['nina', false],
      ['nina@mail', false],
      ['@mail.example', false],
      ['nina@@mail.example', false],
      ['a@b@c.example', false],
      ['nina.mail@example', false],
    ])('checks an e-mail of %j before sending: %s', async (value, fine) => {
      stub({}, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'email').setValue(value)
      expect(field(wrapper, 'email').attributes('aria-invalid')).toBe(fine ? undefined : 'true')
      if (value !== '' && fine) expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
      if (!fine) expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('says its words in Latvian', async () => {
      stub({}, signers())
      const s = await render({ url: '/people/users/n1', locale: 'lv' })
      const block = s.wrapper.get('[data-block="contacts"]')
      expect(block.text()).toContain('Kontakti dokumentos')
      expect(block.text()).toContain('Amats dokumentos')
      expect(block.text()).toContain('Tālrunis')
      expect(block.text()).toContain('E-pasts')
      expect(block.text()).toContain('Drukājas uz dokumentiem, ko šis cilvēks sagatavo. Cilvēks tos var mainīt arī pats, sadaļā „Mani kontakti”.')
      expect(s.wrapper.get('[data-act="save-contacts"]').text()).toBe('Saglabāt kontaktus')
    })

    it('puts no person’s name in any of its sentences', async () => {
      stub({ [`PUT ${T}/users/n1/contacts`]: { status: 200, body: { userId: 'n1', changed: true } } }, signers())
      const { wrapper } = await render({ url: '/people/users/n1' })
      await field(wrapper, 'position').setValue('Lead')
      await saveButton(wrapper).trigger('click')
      await settle(wrapper)
      expect(wrapper.get('[data-block="contacts"]').text()).not.toContain('Nina')
    })
  })

  it('opens the invitation from the top right of Users, and asks for a name and then a code before anything is sent', async () => {
    stub({}, signers())
    const { wrapper } = await render()
    expect(wrapper.find('[data-block="invite"]').exists()).toBe(false)
    await wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(wrapper)
    const panel = wrapper.get('[data-block="invite"]')
    expect(panel.text()).toContain('Invite a person')
    expect(panel.text()).toContain('A name and a personal code with its country.')
    expect(panel.text()).toContain('Name')
    expect(panel.text()).toContain('To tell people apart. If they ever sign in with an ID card, this record is theirs.')
    expect((panel.get('select').element as HTMLSelectElement).value).toBe('LV')
    expect(panel.findAll('option').map((o) => o.text())).toEqual(['LV · Latvia', 'EE · Estonia', 'LT · Lithuania'])

    await button(wrapper, 'Invite').trigger('click')
    expect(wrapper.get('[data-note="invite-problem"]').text()).toBe('A name is needed.')
    await wrapper.get('#invite-name').setValue('Ilmārs Tests')
    await button(wrapper, 'Invite').trigger('click')
    expect(wrapper.get('[data-note="invite-problem"]').text()).toBe('A personal code is needed.')
    expect(writes()).toEqual([])

    await button(wrapper, 'Cancel').trigger('click')
    await settle(wrapper)
    expect(wrapper.find('[data-block="invite"]').exists()).toBe(false)
    // What was typed went with the form.
    await wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(wrapper)
    expect((wrapper.get('#invite-name').element as HTMLInputElement).value).toBe('')
  })

  it('invites a person by name, code and country, says what the row will read, and keeps the code nowhere', async () => {
    stub({ [`POST ${T}/people`]: { status: 201, body: { id: 'new-1' } } }, signers())
    const s = await render()
    await s.wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(s.wrapper)
    await s.wrapper.get('#invite-name').setValue('Ilmārs Tests')
    await s.wrapper.get('#invite-code').setValue(shownCode)
    await button(s.wrapper, 'Invite').trigger('click')
    await settle(s.wrapper)
    expect(writes()).toEqual([{ method: 'POST', url: `${T}/people`, body: { displayName: 'Ilmārs Tests', identityCode: shownCode, country: 'LV' } }])
    expect(s.wrapper.get('[data-said="said"]').text()).toBe('Invited. Ilmārs Tests’s row says invited, not signed in here yet until their first sign-in here.')
    expect(s.wrapper.find('[data-block="invite"]').exists()).toBe(false)
    expect(reads('/access')).toBe(2)
    const store = usePeople(s.pinia)
    expect(JSON.stringify(store.$state)).not.toMatch(anySpelling)
    expect(stored(localStorage)).not.toMatch(anySpelling)
    expect(stored(sessionStorage)).not.toMatch(anySpelling)
  })

  it('sends the country that was chosen', async () => {
    stub({ [`POST ${T}/people`]: { status: 201, body: { id: 'new-2' } } }, signers())
    const { wrapper } = await render()
    await wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(wrapper)
    await wrapper.get('#invite-name').setValue('Mari Test')
    await wrapper.get('[data-block="invite"] select').setValue('EE')
    await wrapper.get('#invite-code').setValue(digits)
    await button(wrapper, 'Invite').trigger('click')
    await settle(wrapper)
    expect(writes()[0]!.body).toMatchObject({ displayName: 'Mari Test', country: 'EE' })
  })

  it.each([
    [409, 'err:membership:conflict', 'A person with that personal code is already in this workspace.'],
    [422, 'err:membership:invalid', 'That name or personal code was not accepted. Check them and try again.'],
    [503, 'err:membership:unavailable', 'This deployment cannot add people just now, so nobody was invited.'],
  ])('says an invitation refused with %s in words, and keeps the form for another try', async (status, code, words) => {
    stub({ [`POST ${T}/people`]: { status, body: { code, detail: 'the register’s own text' } } }, signers())
    const { wrapper } = await render()
    await wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(wrapper)
    await wrapper.get('#invite-name').setValue('Ilmārs Tests')
    await wrapper.get('#invite-code').setValue(shownCode)
    await button(wrapper, 'Invite').trigger('click')
    await settle(wrapper)
    expect(wrapper.get('[data-block="invite"] [data-said="refused"]').text()).toBe(words)
    expect(wrapper.text()).not.toContain('the register’s own text')
    expect((wrapper.get('#invite-name').element as HTMLInputElement).value).toBe('Ilmārs Tests')
    expect(reads('/access')).toBe(1)
  })

  it('does not send a code that cannot be used', async () => {
    stub({}, signers())
    const { wrapper } = await render()
    await wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(wrapper)
    await wrapper.get('#invite-name').setValue('Ilmārs Tests')
    await wrapper.get('#invite-code').setValue('1234')
    await button(wrapper, 'Invite').trigger('click')
    await settle(wrapper)
    expect(writes()).toEqual([])
    expect(wrapper.text()).toContain('a personal code has 11 digits')
  })

  it('says the sign-in, the personal code, the note and the invitation in Latvian', async () => {
    stub({}, signers())
    const s = await render({ url: '/people/users/c1', locale: 'lv' })
    expect(s.wrapper.get('[data-block="way"]').text()).toContain('Personas kods · Latvija')
    expect(s.wrapper.get('[data-act="reveal-code"]').text()).toBe('Parādīt personas kodu')
    expect(s.wrapper.get('[data-block="way"]').text()).toContain('Tā parādīšana tiek ierakstīta piekļuves auditā.')
    expect(s.wrapper.get('[data-block="note"]').text()).toContain('Piezīme')
    expect(s.wrapper.get('[data-act="save-note"]').text()).toBe('Saglabāt piezīmi')
    await go(s, '/people/users/i1')
    expect(s.wrapper.get('[data-panel]').text()).toContain('uzaicināts, šeit vēl nav pieslēdzies')
    await go(s, '/people/users/n1')
    expect(s.wrapper.get('[data-block="way"]').text()).toContain('Aiz šīs personas nav pieslēgšanās')
    await go(s, '/people')
    // The list is named in the reader's language too.
    const karl = s.wrapper.findAll('ul[aria-label="Cilvēki"] > li').find((r) => r.text().includes('Karl Card'))!
    expect(norm(karl.text())).toContain('personas kods · LV')
    await s.wrapper.get('[data-act="invite-open"]').trigger('click')
    await settle(s.wrapper)
    expect(s.wrapper.get('[data-block="invite"]').text()).toContain('Uzaicināt cilvēku')
    expect(s.wrapper.get('[data-block="invite"]').text()).toContain('Vārds un personas kods ar valsti.')
    expect(s.wrapper.get('[data-block="invite"] select').findAll('option').map((o) => o.text())).toEqual(['LV · Latvija', 'EE · Igaunija', 'LT · Lietuva'])
    expect(s.wrapper.text()).not.toContain('configbyte.')
  })
})

describe('People & access › a person who has not been here yet', () => {
  const rows = () => [
    member({ id: 'n1', subjectKey: 'sub:A', displayName: 'Anna Admin', administrator: true, lastSignedInOn: dayAgo(0) }),
    member({ id: 'n2', subjectKey: 'sub:I', displayName: 'Ilze Invited', status: 'invited' }),
    member({ id: 'n3', subjectKey: 'sub:K', displayName: 'Kārlis Known', status: 'active' }),
    member({ id: 'n4', subjectKey: 'sub:T', displayName: 'Toms Gone', status: 'revoked' }),
    member({ id: 'n5', subjectKey: 'sub:P', displayName: 'Pēteris Without', signIn: { signsIn: false } }),
  ]
  const mark = 'invited, not signed in here yet'

  it('marks the invited one and the one with access who never signed in here, and nobody else', async () => {
    stub(undefined, rows())
    const { wrapper } = await render()
    await wrapper.get('input[data-filter="lost"]').setValue(true)
    await settle(wrapper)
    expect(rowOf(wrapper, 'Ilze Invited').text()).toContain(mark)
    expect(rowOf(wrapper, 'Kārlis Known').text()).toContain(mark)
    expect(rowOf(wrapper, 'Anna Admin').text()).not.toContain(mark)
    expect(rowOf(wrapper, 'Anna Admin').text()).toContain('today')
    expect(rowOf(wrapper, 'Toms Gone').text()).toContain('no access any more')
    expect(rowOf(wrapper, 'Toms Gone').text()).not.toContain(mark)
  })

  it('counts and shows exactly those rows under its filter', async () => {
    stub(undefined, rows().slice(0, 4))
    const { wrapper } = await render()
    await wrapper.get('input[data-filter="lost"]').setValue(true)
    await settle(wrapper)
    const label = 'Has not signed in here yet'
    expect(norm(chip(wrapper, label).text())).toBe(`${label} 2`)
    await chip(wrapper, label).trigger('click')
    await settle(wrapper)
    expect(people(wrapper).map((r) => r.get('b').text())).toEqual(['Ilze Invited', 'Kārlis Known'])
  })

  it.each([
    ['n2', mark],
    ['n3', mark],
    ['n5', 'no sign-in behind them'],
  ])('says in the panel of %s where they stand', async (id, words) => {
    stub(undefined, rows())
    const { wrapper } = await render({ url: `/people/users/${id}` })
    expect(norm(wrapper.get('[data-panel] h3 + p').text())).toBe(words)
  })

  it('says the mark and the filter in Latvian', async () => {
    stub(undefined, rows())
    const { wrapper } = await render({ locale: 'lv' })
    expect(wrapper.text()).toContain('uzaicināts, šeit vēl nav pieslēdzies')
    expect(wrapper.text()).toContain('Šeit vēl nav pieslēdzies')
  })
})

describe('People & access › a service’s own word for its group of boxes', () => {
  const labelled = {
    ...vocabulary,
    services: vocabulary.services.map((s) => (s.key === 'stock' ? { ...s, labels: { lv: 'Noliktava' } } : s)),
  }

  it.each([
    ['lv', 'Noliktava'],
    ['en', 'Stock service'],
  ])('heads the group on a role’s page (%s)', async (locale, title) => {
    stub({ [`GET ${R}/config`]: { status: 200, body: labelled } })
    const { wrapper } = await render({ url: '/people/roles/r1', locale })
    expect(wrapper.findAll('details > summary > span').map((s) => s.text())).toContain(title)
  })
})

describe('People & access › the words', () => {
  // Each place with something only it draws, so a place that drew nothing cannot pass for one with every word.
  const places: Record<string, string> = {
    '/people': 'input[data-filter="find"]',
    '/people/users/m4': '[data-link="history"]',
    '/people/roles': '[data-setting]',
    '/people/roles/r1': '[data-act="save-role"]',
    '/people/user-types': '[data-block="corporate"]',
    '/people/user-types/t-clerk': '[data-type-form]',
  }

  // A word missing in a language reads as its key on screen.
  it.each(Object.keys(places).flatMap((p) => ['en', 'lv'].map((l) => [l, p])))('in %s, %s says every word', async (locale, url) => {
    stub()
    const { wrapper } = await render({ url, locale, options: hostOptions([creator()]) })
    expect(wrapper.find(places[url]!).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('configbyte.')
  })

  it('says the head, the filters and a role’s page in Latvian', async () => {
    stub()
    const s = await render({ locale: 'lv' })
    expect(norm(s.wrapper.get('header').text())).toContain('5 cilvēki · 1 administrators · 1 serviss')
    expect(chip(s.wrapper, 'Visi')).toBeDefined()
    expect(s.wrapper.get('input[data-filter="find"]').attributes('placeholder')).toBe('Meklēt cilvēku')
    await go(s, '/people/roles/r1')
    expect(s.wrapper.text()).toContain('Kam tā paredzēta')
    await go(s, '/people/user-types/new')
    expect(s.wrapper.get('h2').text()).toBe('Jauns lietotāja veids')
  })
})
