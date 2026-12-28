// How the Users list reads the people it was given: which of the counts a person
// belongs to, which user type is in force, and how long ago they last signed in.
// Everything here works from the one read of the people, so a count and the rows
// its filter shows can never disagree.
import type { Member } from '../stores/people'
import { daysAgo } from './format'

/** The counts that filter the list. */
export type Show = 'everyone' | 'administrators' | 'nothing' | 'invited' | 'away'

export const SHOWS: Show[] = ['everyone', 'administrators', 'nothing', 'invited', 'away']

/** How many days without signing in make someone *away*. */
export const AWAY_DAYS = 30

/** How many people a page of the list holds. */
export const PAGE_SIZE = 25

/** The most characters a masked personal code is drawn with, however long the code is. */
export const MASK_MAX = 16

/** The most characters a note about a person may have. */
export const NOTE_MAX = 1000

/** The most characters each of a person's contacts may have. */
export const CONTACT_MAX = 100

/** The contacts a person's documents carry. */
export type ContactField = 'position' | 'phone' | 'email'

export const CONTACT_FIELDS: ContactField[] = ['position', 'phone', 'email']

/**
 * Why a contact cannot be sent, or an empty string when it can: `tooLong` over a hundred characters,
 * `invalid` for a phone that is not digits and spaces with at most one leading plus, or an e-mail
 * without exactly one at sign, something before it and a dot after it. An empty value is always fine.
 */
export function contactProblem(field: ContactField, value: string): '' | 'tooLong' | 'invalid' {
  const v = value.trim()
  if (v === '') return ''
  if ([...v].length > CONTACT_MAX) return 'tooLong'
  if (field === 'phone' && !/^\+?[0-9 ]+$/.test(v)) return 'invalid'
  if (field === 'email') {
    const parts = v.split('@')
    if (parts.length !== 2 || parts[0] === '' || !parts[1]!.includes('.')) return 'invalid'
  }

  return ''
}

/** How many characters of a personal note a row of the list shows before it is cut. */
export const NOTE_PREVIEW = 34

/** A personal code as it is drawn before it is shown: one bullet for each character, never more than sixteen. */
export const maskOf = (length: number | undefined): string => '•'.repeat(Math.min(Math.max(length ?? 0, 0), MASK_MAX))

/** What names a person: their email, their personal code and its country, or the lack of any way to sign in. */
export type Way = { kind: 'email'; email: string } | { kind: 'code'; country: string; mask: string } | { kind: 'none' }

/** How the person signs in, as the register read it; null when it did not say, or says only that they do. */
export function wayOf(m: Member): Way | null {
  const s = m.signIn
  if (!s) return null
  if (s.email) return { kind: 'email', email: s.email }
  if (s.country) return { kind: 'code', country: s.country, mask: maskOf(s.length) }
  if (s.signsIn === false) return { kind: 'none' }

  return null
}

/** The first words of a note, on one line, cut with an ellipsis when it runs long. */
export function noteStart(note: string): string {
  const line = note.replace(/\s+/g, ' ').trim()

  return line.length > NOTE_PREVIEW ? `${line.slice(0, NOTE_PREVIEW)}…` : line
}

/** The user type in force: the chart position's while the person sits in one, else their own. */
export const typeInForce = (m: Member) => m.chartUserType ?? m.userType

/** Days since the person last signed in; null when they never did or the day cannot be read. */
export function daysAway(m: Member, now?: Date): number | null {
  return m.lastSignedInOn ? daysAgo(m.lastSignedInOn, now) : null
}

/** Whether the person has not signed in for a month or more. */
export function isAway(m: Member, now?: Date): boolean {
  const n = daysAway(m, now)

  return m.status === 'active' && n !== null && n >= AWAY_DAYS
}

/**
 * Whether the person has not been in this company yet: invited, or given access and never signed in
 * to it. Someone the deployment already knows from elsewhere has access before their first sign-in
 * here, so the invitation's status alone does not say it.
 */
export function notBeenHere(m: { status: string; lastSignedInOn: string | null }): boolean {
  return m.status === 'invited' || (m.status === 'active' && !m.lastSignedInOn)
}

/** Whether a person belongs to a count. Someone who lost access belongs to *Everyone* alone. */
export function belongs(show: Show, m: Member, now?: Date): boolean {
  switch (show) {
    case 'everyone':
      return true
    case 'administrators':
      return m.administrator && m.status !== 'revoked'
    case 'nothing':
      return m.arrival && m.status === 'active'
    case 'invited':
      return notBeenHere(m)
    case 'away':
      return isAway(m, now)
  }
}

/** Each count: the people it shows, those who lost access left out unless they are shown. */
export function counts(people: Member[], withLost: boolean, now?: Date): Record<Show, number> {
  const visible = people.filter((m) => withLost || m.status !== 'revoked')

  return Object.fromEntries(SHOWS.map((s) => [s, visible.filter((m) => belongs(s, m, now)).length])) as Record<Show, number>
}
