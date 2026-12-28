// Who is signed in to the admin app, what each section's owner will judge them
// by, and the sections this deployment has, in the order an import writes them —
// all from the coordinator. The browser holds only its opaque cookie.
import { defineStore } from 'pinia'

import { isSignInTab } from '../lib/again'
import { API_ROOT, ApiError, ASSURANCE_TOO_LOW, del, get, post, put } from '../lib/api'
import { here, quietSignIn, withoutMarker, type QuietWhen } from '../lib/quiet'
import { messageOfMarker, noteSignedOut, type SignInMessage, type SignInWay } from '../lib/signin'
import { isOtherWorkspace, openedFor } from '../lib/workspace'

/** This app's rules for asking whether the person is already signed in. */
const quiet = quietSignIn('configbyte')

/**
 * The address to keep across a sign-in: the one the tab stands on, except that no company's id
 * is written to storage — a company's own page is kept as the list of companies. An address the
 * router reached by itself from "/" counts as "/", which never replaces a kept one.
 */
function addressNow(landing: string): string {
  if (withoutMarker(here()) === landing) return '/'

  return /^\/deployment\/companies\/(?!new(?:[?#]|$))/.test(here()) ? '/deployment/companies' : here()
}

/** A workspace the person is in, as the sign-in answer lists it. */
export interface WorkspaceRef {
  id: string
  name: string
}

/**
 * What the deployment is, as far as the person's own screens need to know: how it
 * is run, whether this person manages it, whether its own company is still to be
 * named, and how recent a sign-in the deployment's own area asks for.
 */
export interface DeploymentState {
  /** `saas` for a deployment that serves many companies; `local` for one that serves one. */
  mode: string
  /** Whether this person manages the deployment. */
  admin: boolean
  /** The deployment's own company has no name yet, and this person is the one to give it. */
  firstRunOwed: boolean
  /** How old, in seconds, a sign-in may be for the deployment's area; null when any age will do. */
  signInAge: number | null
}

export interface Identity {
  /** The person, as the owners name them in their history. */
  subject: string
  /** When the person proved who they are, as an instant; null when it is not known. */
  signedInAt?: string | null
  /** What the deployment is; null when it could not be read. */
  deployment?: DeploymentState | null
  name: string
  loginMethod: string
  loa: string
  tenant: string
  /**
   * The workspace's own name and what it was given; null when they could not be read. `printsContacts` says a product
   * it has prints people's work contacts; a coordinator that does not say it says nothing of the kind.
   */
  workspace?: { name: string; entitlements: { service: string; feature: string }[]; printsContacts?: boolean } | null
  /** Every workspace the person is in; left out for a person in one. */
  workspaces?: WorkspaceRef[]
  /** The name of a workspace the person's access to has ended, said once. */
  workspaceEnded?: string
  /** The name of a workspace the person chose that they are no longer in, said once. */
  workspaceGone?: string
  /** Every section of this deployment, with the person's scopes under its owner's keys. */
  sections: Record<string, string[]>
  presentation: {
    displayName: string
    /** The language to speak: the person's own, else the deployment's. */
    locale: string
    /** The language the person chose for themselves, kept for them on the server; null when they chose none. */
    personLocale: string | null
    /** The language everyone here has, unless they chose their own. */
    deploymentLocale: string
  }
}

/** The coordinator's answer to a change of the person's language: the three members it sets. */
type LanguageAnswer = Pick<Identity['presentation'], 'locale' | 'personLocale' | 'deploymentLocale'>

/** The three language members, and nothing else, of a presentation or an answer. */
function languageOf(from: LanguageAnswer): LanguageAnswer {
  return { locale: from.locale, personLocale: from.personLocale, deploymentLocale: from.deploymentLocale }
}

/**
 * Counts the person's picks of a language, so only the latest one decides what
 * the page shows: an earlier pick answered after it changes nothing on screen.
 */
let languagePicks = 0

/**
 * For each signed-in person, the language members as the coordinator last kept
 * them: what a pick that fails puts back — never a language only shown while
 * another pick was still out.
 */
const confirmedLanguage = new WeakMap<Identity, LanguageAnswer>()

interface SectionLine {
  section: string
}

interface LoginStart {
  authorizeUrl: string
}

interface Logout {
  next?: string
}

/** What the sign-in page reads before anyone is signed in. */
interface LoginWays {
  ways: SignInWay[]
  /** Where the everyday app is, when the deployment names it. */
  appUrl?: string
  /** The deployment's language. */
  language?: string
}

/**
 * Why the admin app is closed to this person before anyone is signed in: the
 * request came from outside the networks the deployment allows, or the sign-in
 * was weaker than the deployment asks for.
 */
export type Closed = '' | 'network' | 'assurance'

/** The coordinator's code for a request from outside the allowed networks. */
const NETWORK_NOT_ALLOWED = 'err:configbyte:networkNotAllowed'

/** The closed state a refusal names, if it names one. */
function closedBy(e: unknown): Closed {
  if (!(e instanceof ApiError) || e.status !== 403) return ''
  if (e.code === NETWORK_NOT_ALLOWED) return 'network'
  if (e.code === ASSURANCE_TOO_LOW) return 'assurance'

  return ''
}

/**
 * An address the page may link to: the web's own, never a script or anything else
 * a link would run.
 */
function webAddress(value: string): string {
  return /^https?:\/\//i.test(value) ? value : ''
}

/**
 * Whether a failure means the coordinator itself did not answer: the request never
 * arrived, or the web server in front of it answered for it. Anything else is the
 * coordinator speaking, and is read as what it says.
 */
function unanswered(e: unknown): boolean {
  if (e instanceof ApiError) return e.status === 502 || e.status === 503 || e.status === 504

  return e instanceof TypeError
}

export const useAdminSession = defineStore('configbyte-session', {
  state: () => ({
    me: null as Identity | null,
    /** The deployment's sections, in the order an import writes them. */
    order: [] as string[],
    /** Whether the first answer has arrived, either way. */
    resolved: false,
    /** The coordinator could not say who is signed in: it did not answer, or it failed. */
    unreachable: false,
    /** Why the app is closed to this person, if it is. */
    closed: '' as Closed,
    /** The ways this deployment offers to sign in, and whether they have been read. */
    ways: [] as SignInWay[],
    waysRead: false,
    /** The ways could not be read; it matters only to someone not signed in. */
    waysFailed: false,
    /** Where the everyday app is, and the deployment's language, from the same read. */
    appUrl: '',
    deploymentLanguage: '',
    /** What the sign-in page says. */
    message: '' as SignInMessage,
    /** The last sign-out did not complete. */
    signOutFailed: false,
    /** The last language picked could not be kept, and the one last kept is back. */
    languageFailed: false,
    /** The person has just come back from a sign-in that asked for a recent one: the area is not pre-judged again. */
    cameBack: false,
    /** The sign-in time for which the server has accepted a call of the area; the browser's clock guesses no more for it. */
    areaAcceptedFor: null as string | null,
    /** The workspace a sign-in is being started for; empty when none is. */
    switchTarget: '',
    /** The last start for another workspace was refused or not answered; cleared when the next one begins. */
    switchFailed: false,
    /** A quiet ask is on its way: the page waits, as it does while loading. */
    asking: false,
    /** A sign-in the person chose is being started: nothing asks meanwhile. */
    starting: false,
    /** The address to open now that somebody is signed in, until the frame has opened it. */
    returnTo: null as string | null,
    /** The path the router sent "/" on to, as the frame saw it; empty when it sent it nowhere. */
    landing: '',
  }),
  getters: {
    /** Whether the person holds any of the scopes, under any section. */
    holdsAny:
      (state) =>
      (scopes: string[]): boolean => {
        if (!state.me) return false
        const held = new Set(Object.values(state.me.sections).flat())

        return scopes.some((s) => held.has(s))
      },

    /** The id of the workspace a sign-in is under way for; empty when none is. */
    switchingTo: (state): string => state.switchTarget,

    /** What the deployment is, as the sign-in answer told it; null when it did not, or could not be read. */
    deployment: (state): DeploymentState | null => state.me?.deployment ?? null,

    /**
     * Whether the menu shows the deployment's own area: the person manages the
     * deployment and it serves many companies. It depends on this answer alone —
     * never on what else the person configures — and on a deployment that could
     * not be read it shows nothing.
     */
    managesDeployment: (state): boolean => state.me?.deployment?.admin === true && state.me.deployment.mode === 'saas',

    /**
     * Whether to say the coordinator is not answering: it could not say who is
     * signed in, or nobody is and the ways to sign in could not be read. Someone
     * signed in works on without the ways.
     */
    notAnswering: (state): boolean => state.unreachable || (state.resolved && !state.me && state.waysFailed),
  },
  actions: {
    /** Ask who is signed in, and what this deployment has. A refusal means "not signed in". */
    async resolve() {
      this.unreachable = false
      const had = this.me !== null
      try {
        const me = await this.readMe()
        // The page is opened for the workspace the first answer names, and stays so until it is loaded again.
        openedFor(me.tenant, me.workspace?.name ?? me.workspaces?.find((w) => w.id === me.tenant)?.name ?? '')
        const lines = await get<{ sections: SectionLine[] }>(`${API_ROOT}/sections`)
        this.returnTo = quiet.signedIn(me.subject)
        this.me = me
        this.order = lines.sections.map((l) => l.section)
        if (this.message === 'ended') this.message = ''
      } catch (e) {
        this.me = null
        this.order = []
        // Anything but "not signed in" means the coordinator could not say who is:
        // the page that says so, never the sign-in page as if nobody were.
        if (!this.closeFor(e)) {
          if (unanswered(e) || !(e instanceof ApiError) || e.status !== 401) this.unreachable = true
          // Nobody is signed in here: before the sign-in page, the authority is asked whether they are.
          else {
            // Read before the ask, which keeps the reason again for the page it comes back to.
            // What a failed sign-in already says stays.
            const ended = quiet.takeEnded() || had
            if (ended && !this.message) this.message = 'ended'
            void this.askQuietly(had ? 'ended' : 'opened')
          }
        }
      } finally {
        this.resolved = true
      }
    },

    /**
     * Read who is signed in. The coordinator answers the first request after the person's access to their
     * workspace ended with a refusal that names the other workspace; that is not an answer that failed, so the
     * read is made once more, once only, and goes on with what that says.
     */
    async readMe(): Promise<Identity> {
      try {
        return await get<Identity>(`${API_ROOT}/me`, { unscoped: true })
      } catch (e) {
        if (!isOtherWorkspace(e)) throw e

        return await get<Identity>(`${API_ROOT}/me`, { unscoped: true })
      }
    },

    /**
     * Read the ways this deployment offers to sign in, once they have been read
     * successfully. Without them the page cannot offer a way in, so to someone not
     * signed in a failure is the coordinator not answering — never an empty list,
     * which would read as "no way is set up here".
     */
    async readWays() {
      if (this.waysRead) return
      this.waysFailed = false
      try {
        const read = await get<LoginWays>(`${API_ROOT}/login/ways`, { unscoped: true })
        this.ways = read.ways ?? []
        this.appUrl = webAddress(read.appUrl ?? '')
        this.deploymentLanguage = read.language ?? ''
        this.waysRead = true
      } catch (e) {
        if (!this.closeFor(e)) this.waysFailed = true
      }
    },

    /**
     * A read found nobody signed in any more: the sign-in ended while the person
     * was working. The whole screen becomes the sign-in page, saying so — once,
     * however many reads were out when it ended. Before anyone is signed in, "not
     * signed in" is just that, and says nothing. A host whose own screens make their
     * own calls calls this when one of their reads is answered that way.
     */
    signInEnded() {
      if (!this.me) return
      this.signOutFailed = false
      this.forget('ended')
      void this.askQuietly('ended')
      // The page needs the ways; they may not have arrived while someone was signed in.
      void this.readWays()
    },

    /** Nobody is signed in any more: forget who was, and what this deployment has for them, and say why. */
    forget(why: SignInMessage) {
      this.me = null
      this.order = []
      this.message = why
      // A language change that failed was this person's; the next one to sign in here may be someone else.
      this.languageFailed = false
    },

    /**
     * Set the person's own language, or clear it with null. The page changes at
     * once; the coordinator then keeps the choice for the person, so it is the same
     * on every computer, and its answer is what the page goes on with. The language
     * everyone here has is sent by its code like any other — the coordinator keeps
     * nothing of the person's own for it. If the choice cannot be kept, the language
     * last kept is put back and the frame says so.
     *
     * Nothing is kept in this browser: the sign-in page's own choice is the
     * browser's, and on a shared computer the next person's sign-in page must not
     * open in this person's language.
     */
    async setLanguage(code: string | null) {
      const me = this.me
      if (!me) return
      const pick = ++languagePicks
      // Until a pick is answered, what the person signed in with is what was kept.
      if (!confirmedLanguage.has(me)) confirmedLanguage.set(me, languageOf(me.presentation))

      this.languageFailed = false
      me.presentation.locale = code ?? me.presentation.deploymentLocale
      try {
        const answer = languageOf(await put<LanguageAnswer>(`${API_ROOT}/me/language`, { language: code }))
        confirmedLanguage.set(me, answer)
        // A later pick has the last word on screen.
        if (pick === languagePicks) Object.assign(me.presentation, answer)
      } catch (e) {
        // A later pick, or a sign-in that ended meanwhile, has the last word; a call refused for another company is answered by the page's notice alone.
        if (pick !== languagePicks || this.me !== me || isOtherWorkspace(e)) return
        Object.assign(me.presentation, confirmedLanguage.get(me))
        this.languageFailed = true
      }
    },

    /**
     * Close the app for a refusal that says why, if it does. A refusal from outside
     * the allowed networks points to where everyday work is — the one way on that
     * such a page can offer, since nothing else here answers from there.
     */
    closeFor(e: unknown): boolean {
      const closed = closedBy(e)
      if (!closed) return false
      this.closed = closed
      if (closed === 'network' && e instanceof ApiError && !this.appUrl) this.appUrl = webAddress(e.related)

      return true
    },

    /**
     * Ask the coordinator who is signed in and which ways it offers — on opening,
     * and again when it did not answer.
     */
    async ask() {
      await Promise.all([this.resolve(), this.readWays()])
    },

    /**
     * Ask, without a page, whether the person is already signed in at the authority, when the
     * rules allow it: the browser leaves and comes back signed in, or marked that nobody is.
     * It names no way and never asks for a recent sign-in. A sign-in tab does not ask: it
     * exists for a sign-in made now. A start that fails leaves the sign-in page as it is.
     */
    async askQuietly(when: QuietWhen) {
      if (this.asking || this.starting || this.switchTarget) return
      if (isSignInTab() || window.location.pathname === '/deployment/sign-in-again') return
      if (!quiet.claim(when, when === 'ended' || this.message === 'ended')) return
      try {
        this.asking = true
        quiet.keep(addressNow(this.landing))
        const start = await post<LoginStart>(`${API_ROOT}/login/start`, { quiet: true }, { unscoped: true })
        const address = webAddress(start.authorizeUrl ?? '')
        if (!address) throw new Error('the sign-in did not start')
        // Replaced, not added: going back must not land on a page that was only waiting.
        window.location.replace(address)
      } catch {
        this.asking = false
        // The page stayed: what it says of an ended sign-in it says now, and no later one is owed it.
        quiet.takeEnded()
      }
    },

    /** A quiet ask came back with nobody signed in. */
    quietRefused() {
      quiet.refused()
    },

    /**
     * Sign in the way a person chose. Every way, the card too, is started by sending
     * the browser to the authority, which reads the card on its own sign-in page; how
     * a sign-in ended comes back on the address. What can go wrong before the browser
     * leaves is said on the page: the coordinator not answering, or the sign-in not
     * starting — each apart from the other.
     */
    async start(way: SignInWay, recent = false) {
      this.message = ''
      quiet.takeEnded()
      try {
        this.starting = true
        // A sign-in asked for as recent keeps its own address, for the page that asked.
        if (recent) quiet.drop()
        else quiet.keep(addressNow(this.landing))
        await this.login(way.key, recent)
      } catch (e) {
        this.starting = false
        if (this.closeFor(e)) return
        if (unanswered(e)) this.unreachable = true
        else this.message = 'failed'
      }
    },

    // The coordinator starts the sign-in and hands the browser to the authority,
    // naming the way the person chose so the authority goes straight to it. These
    // screens never see a secret — the exchange secret and the session key are
    // minted and held on the server.
    // With `recent` it asks for a sign-in made now, for a part of the app that wants one.
    async login(method: string, recent = false) {
      const start = await post<LoginStart>(`${API_ROOT}/login/start`, recent ? { method, recent: true } : { method }, { unscoped: true })
      this.follow(start)
    },

    /** Send the browser to the address a sign-in start answered. Only a web address is followed: anything else is a sign-in that did not start. */
    follow(start: LoginStart) {
      const address = webAddress(start.authorizeUrl ?? '')
      if (!address) throw new Error('the sign-in did not start')
      window.location.assign(address)
    },

    /**
     * Start a sign-in for another workspace the person is in. The way they signed in with is named, so
     * the page of ways is not shown where it need not be. Until the browser leaves, the workspace it is for is
     * `switchingTo` and a second start does nothing; a start that is refused or not answered says so with the
     * message of a sign-in that could not start, and frees the choice again.
     */
    async switchTo(workspace: string) {
      if (this.switchTarget) return
      this.switchTarget = workspace
      this.switchFailed = false
      this.message = ''
      // An address of the workspace being left would name something else in the next one.
      quiet.drop()
      try {
        const method = this.me?.loginMethod
        const start = await post<LoginStart>(`${API_ROOT}/login/start`, method ? { method, workspace } : { workspace }, { unscoped: true })
        this.follow(start)
      } catch {
        this.switchTarget = ''
        this.switchFailed = true
        this.message = 'failed'
      }
    },

    /**
     * Tell the coordinator the line about an ended or gone workspace was shown, so it is not said again.
     * When it answers, the store forgets both names; a failure is passed over and the names stay, so the
     * next load says it again.
     */
    async noteShown() {
      try {
        await del(`${API_ROOT}/me/workspace-notice`, { unscoped: true })
      } catch {
        return
      }
      if (this.me) {
        delete this.me.workspaceEnded
        delete this.me.workspaceGone
      }
    },

    /** Ask who is signed in once more, from the network, naming no workspace; null when it cannot be read. Nothing held is replaced. */
    async readCurrent(): Promise<Identity | null> {
      try {
        return await get<Identity>(`${API_ROOT}/me`, { cache: 'no-store', unscoped: true })
      } catch {
        return null
      }
    },

    /**
     * Ask who is signed in again, comparing with `pinned` (the person a page was opened for)
     * or else with the person held, and with the workspace held. `same` replaces what is held with the fresh answer; `other`
     * means somebody else is signed in now, or nobody is (nothing held is replaced); `failed`
     * means the answer could not be read.
     */
    async reread(pinned?: string): Promise<'same' | 'other' | 'failed' | 'moved'> {
      const held = this.me
      if (!held) return 'other'
      try {
        // Asked of the network every time: a comparison made on a cached answer compares nothing.
        const me = await get<Identity>(`${API_ROOT}/me`, { cache: 'no-store', unscoped: true })
        if (me.subject !== (pinned || held.subject)) return 'other'
        // The same person, signed in to another workspace now: the page was opened for the one it holds.
        if (me.tenant !== held.tenant) return 'other'
        // The register could not be read just then for the same person: what is known is kept, not thrown away.
        if (!me.deployment && held.deployment) me.deployment = held.deployment
        if (this.me === held) this.me = me

        return 'same'
      } catch (e) {
        // The answer was a refusal that names another workspace: the page's notice says so, and this says nothing.
        if (isOtherWorkspace(e)) return 'moved'

        return e instanceof ApiError && e.status === 401 ? 'other' : 'failed'
      }
    },

    /**
     * Read the marker a sign-in that was turned away came back with: the browser
     * navigated to the authority and back, so the reason arrives on the address.
     */
    readMarker(marker: string) {
      // What a failed sign-in says takes the place of an ended one.
      if (marker) quiet.takeEnded()
      if (marker === 'network' || marker === 'assurance') this.closed = marker
      else this.message = messageOfMarker(marker)
    },

    /** Leave the closed page for the sign-in, dropping the marker that brought it. */
    reopen() {
      this.closed = ''
      window.history.replaceState(window.history.state, '', window.location.pathname)
    },

    /**
     * Sign out here, and at the authority when it asks. A sign-out that does not
     * complete is said — the person may be on a shared computer — and leaves the
     * session as it was.
     */
    async logout() {
      this.signOutFailed = false
      // From the press on, this tab asks nothing by itself, however the sign-out goes.
      quiet.signedOut()
      let out: Logout
      try {
        out = await post<Logout>(`${API_ROOT}/logout`, undefined, { unscoped: true })
      } catch {
        this.signOutFailed = true

        return
      }
      this.forget('signedOut')
      if (out.next) {
        noteSignedOut()
        window.location.assign(out.next)
      }
    },
  },
})
