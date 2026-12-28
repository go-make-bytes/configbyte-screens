// When an app may ask, without showing a page, whether its person is already signed in, and the
// address it opens again after a sign-in. Plain rules over the tab's session storage, with no
// framework in them; who asks, and when it looks, is the app's.
//
// A browser that refuses session storage gets no quiet ask at all: without it an ask could not
// be remembered across the redirect, and could repeat for ever.
import { ownAddress, type Resolver } from './again'

/** The marker a quiet sign-in comes back with when nobody is signed in. */
export const QUIET_MARKER = 'signin_required'

/** The least time between two asks of one tab. */
export const QUIET_WAIT_MS = 10_000

/** How long after coming back to the tab before it is acted on. */
export const RETURN_SETTLE_MS = 400

/**
 * Call `act` a moment after the person is back at the tab, once for one return, and not at all
 * when they pressed or typed something on the page meanwhile: what they chose goes first.
 * Answers the way to stop listening.
 */
export function whenReturned(act: () => void): () => void {
  let timer: number | undefined
  const forget = () => {
    window.clearTimeout(timer)
    timer = undefined
  }
  const back = () => {
    if (document.visibilityState === 'hidden' || timer !== undefined) return
    timer = window.setTimeout(() => {
      timer = undefined
      if (document.visibilityState !== 'hidden') act()
    }, RETURN_SETTLE_MS)
  }
  const chosen = ['pointerdown', 'keydown']
  document.addEventListener('visibilitychange', back)
  window.addEventListener('focus', back)
  for (const type of chosen) window.addEventListener(type, forget, true)

  return () => {
    forget()
    document.removeEventListener('visibilitychange', back)
    window.removeEventListener('focus', back)
    for (const type of chosen) window.removeEventListener(type, forget, true)
  }
}

/** Why an ask is wanted: the app was opened, its sign-in ended, or the person came back to the tab. */
export type QuietWhen = 'opened' | 'ended' | 'returned'

/** The address the tab stands on: path, query and hash. */
export function here(): string {
  const { pathname, search, hash } = window.location

  return `${pathname}${search}${hash}`
}

function framed(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/**
 * The address without the marker a sign-in came back with. It takes any address and never
 * throws; slashes at the start become one, so the answer is always a path of this site.
 */
export function withoutMarker(address: string): string {
  const local = address.replace(/^[/\\]{2,}/, '/')
  const [, path, query, hash] = /^([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/.exec(local) ?? []
  const params = new URLSearchParams(query)
  if (!params.has('error')) return local
  params.delete('error')
  const left = params.toString()

  return `${path ?? ''}${left ? `?${left}` : ''}${hash ?? ''}`
}

/** A short print of a subject, to tell one person from another without keeping who they are. */
function print(subject: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < subject.length; i += 1) hash = Math.imul(hash ^ subject.charCodeAt(i), 0x01000193)

  return (hash >>> 0).toString(16)
}

/**
 * The kept address if the app can open it: one of its own router's, never another site's and
 * never one the router does not know.
 */
export function keptRoute(router: Resolver, kept: string | null): string | null {
  // Control characters are dropped by address parsers, which could turn a path into another site's.
  // eslint-disable-next-line no-control-regex
  const own = ownAddress(router, kept && /[\u0000-\u001f]/.test(kept) ? null : kept)
  if (!own) return null
  const matched = router.resolve(own).matched as { path?: string }[]

  return matched.some((record) => record.path?.includes(':pathMatch')) ? null : own
}

/** One app's rules; `app` keeps its entries in session storage apart from another app's. */
export function quietSignIn(app: string) {
  const key = (name: string) => `${app}.quiet.${name}`

  function attempt<T>(work: (storage: Storage) => T, otherwise: T): T {
    try {
      return work(window.sessionStorage)
    } catch {
      return otherwise
    }
  }

  return {
    /**
     * Whether to ask now; a yes is recorded as the ask made. Never in a frame, never after this
     * tab signed out, never while the address says how a sign-in went wrong, never twice within
     * the wait, and an ask that did not sign anybody in is repeated only on coming back to the tab.
     * `ended` says that the page it comes back to has to say that the sign-in ended: the ask was
     * made because it did, or the page that asks is saying it.
     */
    claim(when: QuietWhen, ended = when === 'ended'): boolean {
      if (framed()) return false
      const marker = new URLSearchParams(window.location.search).get('error')
      if (marker && marker !== QUIET_MARKER) return false

      return attempt((s) => {
        if (s.getItem(key('out'))) return false
        if (when !== 'returned' && s.getItem(key('asked'))) return false
        const last = Number(s.getItem(key('at')) ?? Number.NaN)
        const now = Date.now()
        if (now >= last && now - last < QUIET_WAIT_MS) return false
        s.setItem(key('at'), String(now))
        s.setItem(key('asked'), '1')
        // The ask replaces the page, so what is to be said is kept for the page it comes back to.
        if (ended) s.setItem(key('ended'), '1')

        return true
      }, false)
    },

    /** The tab came back from an ask with nobody signed in. */
    refused(): void {
      attempt((s) => s.setItem(key('asked'), '1'), undefined)
    },

    /** The person pressed sign out in this tab: it asks no more until somebody signs in. */
    signedOut(): void {
      attempt((s) => {
        s.setItem(key('out'), '1')
        s.removeItem(key('return'))
        s.removeItem(key('ended'))
      }, undefined)
    },

    /**
     * Whether an ask was made because the sign-in had ended, answered once: the reason is
     * dropped with the reading. A caller that only wants it gone reads it and looks no further.
     */
    takeEnded(): boolean {
      return attempt((s) => {
        const kept = s.getItem(key('ended')) !== null
        s.removeItem(key('ended'))

        return kept
      }, false)
    },

    /** Keep the address to open after the sign-in. The start page never replaces one already kept. */
    keep(address: string): void {
      const wanted = withoutMarker(address)
      if (wanted === '/') return
      attempt((s) => s.setItem(key('return'), wanted), undefined)
    },

    /** Forget the kept address: the sign-in about to start is for something else. */
    drop(): void {
      attempt((s) => s.removeItem(key('return')), undefined)
    },

    /**
     * Somebody is signed in. Answers the kept address, once; none when the person is not the one
     * this tab held before.
     */
    signedIn(subject: string): string | null {
      return attempt((s) => {
        const kept = s.getItem(key('return'))
        const before = s.getItem(key('who'))
        const now = print(subject)
        for (const name of ['return', 'asked', 'out', 'ended']) s.removeItem(key(name))
        s.setItem(key('who'), now)

        return before && before !== now ? null : kept
      }, null)
    },
  }
}
