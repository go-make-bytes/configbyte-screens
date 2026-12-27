// The ways out of a page that the router does not see: the workspace menu, Sign
// out, and the app loading itself again. A page with changes not saved holds
// them for as long as it stands; one page at a time does.

export interface LeaveHold {
  /**
   * Ask before `go`; false when nothing is unsaved, so nothing was asked. `go`
   * answers whether the app is on its way out: if not, the page stays held.
   */
  ask(go: () => Promise<boolean>): boolean
  /** Stop the browser asking: the app is about to load itself again. */
  letGo(): void
}

let held: LeaveHold | null = null

export function holdLeaving(hold: LeaveHold): () => void {
  held = hold

  return () => {
    if (held === hold) held = null
  }
}

/** Do what leaves the app, after the page's question where it has one; answers whether it asked. */
export function beforeLeaving(go: () => Promise<boolean>): boolean {
  if (held?.ask(go)) return true
  void go()

  return false
}

export function leaveWithoutAsking(): void {
  held?.letGo()
}
