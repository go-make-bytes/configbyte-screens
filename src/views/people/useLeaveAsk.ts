// Leaving a page with changes not saved asks first, in place: every way out of
// it through the router, the browser's back and another item of the same kind
// too, and the frame's own ways out of the app. A reload or a closed tab asks
// through the browser's own question. Moving about inside the page asks nothing.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { holdLeaving } from '../../lib/leaveGuard'
import { keepFocusOnPage, seeQuestion } from './seeQuestion'

function browserQuestion(event: BeforeUnloadEvent) {
  event.preventDefault()
  // Older browsers ask only when this is set too.
  event.returnValue = ''
}

/**
 * `pages` are the names of the routes the page stands at; `unsaved` says whether
 * something would be lost by leaving now.
 */
export function useLeaveAsk(pages: string[], unsaved: () => boolean) {
  const router = useRouter()
  /** What was asked for while the question stands; empty when none does. */
  const askedFor = ref('')
  let passing = false
  /** Counts every ask, the same one made again included. */
  const times = ref(0)

  /** What leaving the app was asked to do, when it was not an address. */
  let out: (() => Promise<boolean>) | null = null
  /** The app is on its way out, so the browser has nothing to ask. */
  const going = ref(false)

  function holdBrowser(on: boolean) {
    if (on) window.addEventListener('beforeunload', browserQuestion)
    else window.removeEventListener('beforeunload', browserQuestion)
  }
  // Registered only while something is unsaved: a listener left in place slows going back to the page.
  watch(() => unsaved() && !going.value, holdBrowser, { immediate: true })

  function letGo() {
    going.value = true
    holdBrowser(false)
  }

  const release = holdLeaving({
    ask(go) {
      if (!unsaved()) return false
      out = go
      times.value += 1
      askedFor.value = `out:${times.value}`

      return true
    },
    letGo,
  })

  /** Move on without asking: what is on the page is saved or gone. */
  async function pass(go: () => Promise<unknown>) {
    passing = true
    try {
      await go()
    } finally {
      passing = false
    }
  }

  const stopAsking = router.beforeEach((to, from) => {
    if (passing || !pages.includes(String(from.name))) return true
    if (to.name === from.name && to.params.id === from.params.id) return true
    if (!unsaved()) return true
    out = null
    askedFor.value = to.fullPath
    times.value += 1

    return false
  })
  onBeforeUnmount(() => {
    stopAsking()
    release()
    holdBrowser(false)
  })

  /** The question goes; what it was asked for is handed over. */
  function take() {
    const asked = { to: askedFor.value, go: out }
    askedFor.value = ''
    out = null

    return asked
  }

  /** The answer to leave: go where was asked for. */
  const leave = () => goOut(take())

  /**
   * A save of what this page shows has landed: what was asked for while it was
   * on its way, to be done now. Null when nothing was, or when something typed
   * since is still unsaved, and the question then stands.
   */
  function landed(): (() => Promise<void>) | null {
    if (!askedFor.value || unsaved()) return null
    const asked = take()

    return () => goOut(asked)
  }

  async function goOut({ to, go }: ReturnType<typeof take>) {
    if (!go) {
      await pass(() => router.push(to))

      return
    }
    letGo()
    if (await go()) return
    going.value = false
    holdBrowser(unsaved())
    await nextTick()
    keepFocusOnPage()
  }

  // Nothing left to lose, after Cancel or a tick taken back: the question goes, and the person stays. Only a
  // save that lands does what was asked for.
  watch(
    () => !unsaved(),
    (none) => {
      if (none) take()
    },
  )

  watch(times, () => seeQuestion(() => askedFor.value !== ''), { flush: 'post' })

  /** The answer to stay. */
  async function stay() {
    take()
    await nextTick()
    keepFocusOnPage()
  }

  return { askedFor, pass, leave, stay, landed }
}
