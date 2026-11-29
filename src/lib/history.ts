// History across the services: each keeps its own history and answers it a page
// at a time, newest first. This screen keeps no copy; it reads each one and lays
// the pages side by side as one list.
//
// Several pages can only be merged up to the oldest line each of them has
// reached: a service with older lines still unread may hold a line newer than
// another service's oldest. So the list shows lines down to that horizon, and
// *Show older* reads the next page of each service that has more.
import type { HistoryLine, LineWords } from '../options'

/** One stream read page by page: one service, with the query that keeps its lines. */
export interface Stream {
  key: string
  section: string
  query: string
  filter: string
  lines: HistoryLine[]
  more: boolean
  /** Whether its first page was asked for since it was last restarted. */
  started: boolean
  /** Counts restarts, so a page that answers after one is let go. */
  epoch: number
  /** How it could not be read: not answering, or refused. Empty means it was read. */
  failed: '' | 'unanswered' | 'refused'
  /** The words the refusal came with, for a person; empty when it came with none. */
  reason: string
  /** The status of the refusal; zero when there was none. */
  status: number
}

/** A new stream, not read yet. */
export function newStream(input: { key: string; section: string; query: string; filter: string }): Stream {
  return { ...input, lines: [], more: false, started: false, epoch: 0, failed: '', reason: '', status: 0 }
}

/** A line placed in the merged list. */
export interface Placed {
  stream: Stream
  line: HistoryLine
  when: number
}

/** The time a line happened, as a number; a line whose time cannot be read sorts last. */
function whenOf(line: HistoryLine): number {
  const n = Date.parse(line.at)

  return Number.isNaN(n) ? 0 : n
}

/**
 * The lines of the shown streams, newest first, down to the horizon: the newest
 * of the oldest lines read from each stream that has more. A line older than it
 * waits until the stream holding the gap is read further.
 */
export function merge(streams: Stream[]): { lines: Placed[]; more: boolean } {
  const limiting = streams.filter((s) => s.more && s.lines.length > 0)
  const horizon = limiting.length ? Math.max(...limiting.map((s) => whenOf(s.lines[s.lines.length - 1]!))) : -Infinity
  const order = new Map(streams.map((s, i) => [s, i]))
  const lines = streams
    .flatMap((stream) => stream.lines.map((line) => ({ stream, line, when: whenOf(line) })))
    .filter((p) => p.when >= horizon)
    .sort((a, b) => b.when - a.when || order.get(a.stream)! - order.get(b.stream)! || (a.line.id < b.line.id ? 1 : -1))

  return { lines, more: streams.some((s) => s.more) }
}

/**
 * A long hash cut to what a person compares by eye: the digits only, the name of
 * the algorithm in front of them (`sha256:`) left off, since it is the same on every line.
 */
export function shortHash(hash: string): string {
  const digits = hash.replace(/^[a-z][a-z0-9-]*:/i, '')

  return digits.length > 12 ? `${digits.slice(0, 4)}…${digits.slice(-4)}` : digits
}

/** The names a register line needs, looked up from the register's own lists. */
export interface Names {
  /** A member by the register's id. */
  member(id: string): string
  role(id: string): string
  type(id: string): string
  position(id: string): string
  /** A box's words, by the permission as it travels. */
  box(permission: string): string
  /** What a workspace was given or lost, in words: the host's, else its service's name; empty when neither names it. */
  entitlement(service: string, feature: string): string
  /** A service by the name the register lists it under, or the screens' own title when it is the register; empty when unknown. */
  service(key: string): string
  /** What a level of a service's ladder lets its holder do, in words; empty when nobody names it. */
  grant(group: string, level: string): string
  /** Whether a member is a service the workspace runs on rather than a person. */
  isService(id: string): boolean
  /** Whether a member is an assistant: one person's own, through which their AI app works. */
  isAssistant(id: string): boolean
  /** Whether the actor of a line is that member: the person wrote about themselves. */
  isSelf(id: string, actor: string): boolean
}

/** Corporate login issuers a person knows by name, by the host of the issuer's address. */
const KNOWN_LOGINS: Record<string, string> = {
  'login.microsoftonline.com': 'Microsoft',
  'sts.windows.net': 'Microsoft',
  'accounts.google.com': 'Google',
}

/** The name a corporate login's issuer goes by, when it is one a person knows; empty otherwise. */
export function loginName(issuer: string): string {
  try {
    const host = new URL(issuer).host.toLowerCase()

    return Object.prototype.hasOwnProperty.call(KNOWN_LOGINS, host) ? KNOWN_LOGINS[host]! : ''
  } catch {
    return ''
  }
}

/** An address as a person reads it: without the scheme. */
const withoutScheme = (address: string) => address.replace(/^https?:\/\//i, '')

/**
 * Drops the line of an administrator being made or unmade by whoever runs the
 * deployment when the register also wrote the role line that says the same,
 * at the same moment, by the same actor, about the same member: one act, one line.
 */
export function withoutPairedAdministratorLines<T extends { line: HistoryLine }>(lines: T[]): T[] {
  const same = (a: HistoryLine, b: HistoryLine) => a.at === b.at && a.actor === b.actor && (a.userId ?? '') === (b.userId ?? '')
  const says = (l: HistoryLine, kind: string) => l.kind === kind && isAdministrator(l.payload ?? {})
  const partner: Record<string, string> = { administratorSetByOperator: 'roleGranted', administratorUnsetByOperator: 'roleRevoked' }

  return lines.filter((d) => {
    const want = partner[d.line.kind]

    return !want || !lines.some((o) => o !== d && same(o.line, d.line) && says(o.line, want))
  })
}

/** A line as the screen draws it: whose act, the sentence, and what to show beneath. */
export interface Worded {
  /** Who the line is about first: the person who acted, or the member it happened to. */
  who: { member?: string; actor?: string }
  words: LineWords
  detail?: LineWords
}

const W = 'configbyte.history.lines'

const asText = (v: unknown) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v))
const asList = (v: unknown) => (Array.isArray(v) ? v.map(asText) : [])

/**
 * The two lines every owner writes for its own part: an import that wrote it,
 * and an export that read it out. The file itself is named by its hash, which
 * is how a file in hand is matched to its lines.
 */
export function transportWords(line: HistoryLine): Worded | null {
  const p = line.payload ?? {}
  if (line.kind === 'configExported') {
    return { who: { actor: line.actor }, words: { key: `${W}.exported` }, ...(p.partHash ? { detail: { key: `${W}.part`, values: { part: shortHash(asText(p.partHash)) } } } : {}) }
  }
  if (line.kind !== 'configApplied') return null
  let changed = 0
  let unchanged = 0
  for (const value of Object.values(p)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const c = value as Record<string, unknown>
    changed += Number(c.added ?? 0) + Number(c.changed ?? 0)
    unchanged += Number(c.unchanged ?? 0)
  }
  const words: LineWords = changed
    ? { key: `${W}.imported`, values: { changed: String(changed), unchanged: String(unchanged) } }
    : { key: `${W}.importedNothing` }
  const file = asText(p.documentHash)
  const part = asText(p.partHash)
  const detail: LineWords | undefined =
    file && part
      ? { key: `${W}.fileAndPart`, values: { file: shortHash(file), part: shortHash(part) } }
      : part
        ? { key: `${W}.part`, values: { part: shortHash(part) } }
        : undefined

  return { who: { actor: line.actor }, words, ...(detail ? { detail } : {}) }
}

/** Whether a service role is the administrator's own box. */
const isAdministrator = (p: Record<string, unknown>) => p.group === 'membership' && p.level === 'admin'

/**
 * A line of the membership register in words. Lines the register writes when
 * someone arrives are about the person who arrived; every other line is about
 * the person who acted. A kind this screen does not know answers null.
 */
export function registerWords(line: HistoryLine, names: Names): Worded | null {
  const transport = transportWords(line)
  if (transport) return transport

  const p = line.payload ?? {}
  const member = asText(line.userId)
  const person = member ? names.member(member) : ''
  const by = (key: string, values: Record<string, string> = {}): Worded => ({ who: { actor: line.actor }, words: { key: `${W}.${key}`, values } })
  const about = (key: string, values: Record<string, string> = {}): Worded => ({ who: { member }, words: { key: `${W}.${key}`, values } })
  const role = asText(p.name) || names.role(asText(p.roleId))
  const type = names.type(asText(p.userTypeId)) || asText(p.name)
  const position = asText(p.name) || names.position(asText(p.positionId))

  switch (line.kind) {
    case 'tenantCreated':
      return by('tenantCreated', { name: asText(p.name) })
    case 'tenantRenamed':
      return by('tenantRenamed', { from: asText(p.from), to: asText(p.to) })
    case 'userInvited':
      return by('userInvited', { person: person || asText(p.displayName) })
    case 'claimAttached':
      // A service takes up no invitation: it is connected to the workspace.
      return about(names.isService(member) ? 'serviceConnected' : 'claimAttached')
    case 'directoryAdmitted':
      return about('directoryAdmitted')
    case 'userRevoked':
      return names.isAssistant(member) ? by('assistantRemoved', { name: person }) : by('userRevoked', { person })
    // An assistant is added for one person, chosen then; each line names it as it
    // was called then. Its roles are given and taken in the lines every member's are.
    case 'assistantAdded':
      return by('assistantAdded', { name: asText(p.name), person: names.member(asText(p.personId)) })
    case 'assistantRenamed':
      return by('assistantRenamed', { from: asText(p.from), to: asText(p.to) })
    case 'noteChanged':
      return by(p.cleared === true ? 'noteCleared' : 'noteChanged', { person })
    // The line says only that the contacts changed, never what they say. A person
    // writing their own is not named a second time.
    case 'contactsChanged': {
      const key = p.cleared === true ? 'contactsCleared' : 'contactsChanged'

      return names.isSelf(member, line.actor) ? by(`${key}Own`) : by(key, { person })
    }
    case 'roleGranted':
    case 'roleRevoked': {
      const given = line.kind === 'roleGranted'
      if (isAdministrator(p)) return by(given ? 'administratorOn' : 'administratorOff', { person })
      const service = names.service(asText(p.service))
      const key = `serviceRole${given ? 'Granted' : 'Revoked'}${service ? '' : 'Elsewhere'}`
      const what = names.grant(asText(p.group), asText(p.level)) || `${asText(p.group)} · ${asText(p.level)}`

      return by(key, { person, what, service })
    }
    case 'administratorSetByOperator':
      return about('administratorByOperator')
    case 'administratorUnsetByOperator':
      return about('administratorOffByOperator')
    case 'administratorSeeded':
      return about('administratorSeeded')
    case 'tenantRoleDefined':
      return by('roleDefined', { role })
    case 'tenantRoleSeeded':
      // The role every assistant starts in is made with the workspace's first one.
      return p.seed === 'assistant' ? by('roleSeededWithAssistant', { role }) : by('roleSeeded', { role })
    case 'tenantRoleRenamed': {
      // Written when the name or the names in other languages change: a name
      // that stayed means only the names in other languages did.
      const from = asText(p.from)
      const to = asText(p.to)

      return from === to ? by('roleNamesChanged', { role: to || role }) : by('roleRenamed', { from, to })
    }
    case 'tenantRoleDescribed':
      return by('roleDescribed', { role })
    case 'tenantRoleDeleted':
      return by('roleDeleted', { role })
    case 'tenantRoleGranted':
      return by('roleGranted', { person, role })
    case 'tenantRoleRevoked':
      return by('roleRevoked', { person, role })
    case 'tenantRoleReconfigured': {
      const added = asList(p.added).map((b) => names.box(b))
      const removed = asList(p.removed).map((b) => names.box(b))
      const key = added.length && removed.length ? 'roleTicksBoth' : added.length ? 'roleTicksAdded' : 'roleTicksRemoved'

      return by(key, { role, added: added.join(', '), removed: removed.join(', ') })
    }
    case 'userTypeDefined':
      return by('typeDefined', { type: asText(p.name) || type })
    case 'userTypeChanged':
      return by('typeChanged', { type: asText(p.name) || type })
    case 'userTypeDeleted':
      return by(type ? 'typeDeleted' : 'typeDeletedUnnamed', { type })
    case 'userTypeAssigned':
      if (p.source === 'workspaceDefault') return about('typeByDefault', { type })
      if (p.source === 'corporateLoginDefault') return about('typeByCorporateLogin', { type })

      return by('typeAssigned', { person, type })
    case 'defaultUserTypeSet':
      return by('typeIsDefault', { type })
    case 'corporateLoginDefaultSet':
      return asText(p.userTypeId) ? by('corporateLoginSet', { type }) : by('corporateLoginCleared')
    case 'chartPositionAdded':
      return by('positionAdded', { position })
    case 'chartPositionRenamed':
      // As a role's: a name that stayed means only the names in other languages changed.
      return asText(p.from) === asText(p.name) ? by('positionNamesChanged', { position }) : by('positionRenamed', { from: asText(p.from), position })
    case 'chartPositionMoved':
      return by('positionMoved', { position })
    case 'chartPositionRemoved':
      return by(position ? 'positionRemoved' : 'positionRemovedUnnamed', { position })
    case 'chartPositionPermissionsSet': {
      // The line carries the boxes before and after; one that carries only the
      // result cannot say what changed.
      if (!Array.isArray(p.from) || !Array.isArray(p.permissions)) return by('positionSees', { position })
      const before = asList(p.from)
      const after = asList(p.permissions)
      const added = after.filter((b) => !before.includes(b)).map((b) => names.box(b))
      const removed = before.filter((b) => !after.includes(b)).map((b) => names.box(b))
      if (!added.length && !removed.length) return by('positionSees', { position })
      const key = added.length && removed.length ? 'positionSeesBoth' : added.length ? 'positionSeesAdded' : 'positionSeesRemoved'

      return by(key, { position, boxes: (added.length ? added : removed).join(', '), added: added.join(', '), removed: removed.join(', ') })
    }
    case 'chartPositionUserTypeSet':
      return asText(p.userTypeId) ? by('positionGivesType', { position, type }) : by('positionGivesNoType', { position })
    case 'chartPersonPlaced':
      return by('personPlaced', { person, position: names.position(asText(p.positionId)) })
    case 'chartPersonRemoved':
      return by('personUnplaced', { person, position: names.position(asText(p.positionId)) })
    case 'directoryAttached':
    case 'directoryDetached': {
      const issuer = asText(p.issuer)
      const name = loginName(issuer)
      const key = `${line.kind}${name ? 'Named' : ''}`
      const worded = by(key, { name })

      return issuer ? { ...worded, detail: { key: `${W}.address`, values: { address: withoutScheme(issuer) } } } : worded
    }
    case 'tenantEntitled':
    case 'tenantEntitlementRevoked': {
      const what = names.entitlement(asText(p.service), asText(p.feature))
      const gained = line.kind === 'tenantEntitled'

      return by(`${gained ? 'entitled' : 'entitlementRevoked'}${what ? '' : 'Unnamed'}`, { what })
    }
    default:
      return null
  }
}

/**
 * Names the register's lines carry by id only, learnt from the lines themselves:
 * a user type or a position that was deleted is named only in the lines written
 * before it went.
 */
export function namesFromLines(lines: HistoryLine[]): { types: Map<string, string>; positions: Map<string, string> } {
  const types = new Map<string, string>()
  const positions = new Map<string, string>()
  for (const line of lines) {
    const p = line.payload ?? {}
    if ((line.kind === 'userTypeDefined' || line.kind === 'userTypeChanged') && p.userTypeId && p.name && !types.has(asText(p.userTypeId))) {
      types.set(asText(p.userTypeId), asText(p.name))
    }
    if ((line.kind === 'chartPositionAdded' || line.kind === 'chartPositionRenamed') && p.positionId && p.name && !positions.has(asText(p.positionId))) {
      positions.set(asText(p.positionId), asText(p.name))
    }
  }

  return { types, positions }
}
