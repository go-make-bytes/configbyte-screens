// Put the leave question where it is seen and answered. It may be asked for from
// a menu that covers the page and takes the focus back when it closes, or by the
// browser's back, which also puts the scroll back: so this waits for both.

const QUESTION = '[data-ask="leave"]'
/** A menu, or the drawer a phone opens, still over the page. */
const OVER = '[role="menu"], [role="dialog"]'
const STEP = 25
const PATIENCE = 40
const SETTLE = 100

export function seeQuestion(stillAsked: () => boolean): void {
  let waited = 0

  function show() {
    if (!stillAsked()) return
    const question = document.querySelector<HTMLElement>(QUESTION)
    if (!question) return
    // At once, never an animated scroll, so nothing moves for someone who asked for no motion.
    question.scrollIntoView?.({ block: 'center', behavior: 'instant' })
    // The answer that changes nothing is the last one.
    const answers = question.querySelectorAll('button')
    answers[answers.length - 1]?.focus({ preventScroll: true })
  }

  function wait() {
    if (!stillAsked()) return
    if (waited < PATIENCE && document.querySelector(OVER)) {
      waited += 1
      setTimeout(wait, STEP)
    } else setTimeout(show, SETTLE)
  }

  setTimeout(wait, 0)
}

/** After "Stay": where nothing took the focus back, it goes to the page's Save, else to its name field. */
export function keepFocusOnPage(): void {
  if (document.activeElement && document.activeElement !== document.body) return
  const at = document.querySelector<HTMLElement>('[data-act^="save-"]:not([disabled])') ?? document.querySelector<HTMLElement>('#role-name, #type-name')
  at?.focus()
}
