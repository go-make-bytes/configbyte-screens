// The boxes that need another box, as a role's page and a user type's page draw
// them: what a tick brings with it, which box is held ticked and why, and what
// one saved without it still misses. Opening a page changes no tick; a save
// does, so it is what mends.
import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { neededBy, withNeeded, type Box } from '../../lib/boxes'
import { useAdminOptions } from '../../options'

export interface NeedNote {
  /** Ticked, and not to be unticked while another box needs it. */
  held: boolean
  /** What the row says of it; empty when no box needs it. */
  text: string
  /** The boxes the row names. */
  by: string[]
}

export function useNeeds(boxes: () => Box[], ticked: Ref<Set<string>>, labelOf: (box: Box) => string) {
  const { t } = useI18n()
  const options = useAdminOptions()
  const needs = computed(() => options.roles?.needs ?? {})
  const shown = computed(() => new Set(boxes().map((b) => b.name)))

  const notes = computed(() => {
    const words = new Map(boxes().map((b) => [b.name, labelOf(b)]))
    const out = new Map<string, NeedNote>()
    for (const name of shown.value) {
      const by = neededBy(name, ticked.value, needs.value, shown.value)
      if (!by.length) continue
      const held = ticked.value.has(name)
      const text = t(held ? 'configbyte.people.boxes.heldBy' : 'configbyte.people.boxes.missing', { boxes: by.map((n) => words.get(n)).join(', ') })
      out.set(name, { held, text, by })
    }

    return out
  })

  /** A needed box is not ticked: a save adds it. */
  const missing = computed(() => [...notes.value.values()].some((n) => !n.held))

  /** Tick or untick one box; ticking brings what it needs. */
  function tick(name: string, on: boolean) {
    const next = new Set(ticked.value)
    if (on) next.add(name)
    else next.delete(name)
    ticked.value = on ? withNeeded(next, [name], needs.value, shown.value) : next
  }

  /** Tick everything the ticked boxes need, as a save does. */
  function complete() {
    ticked.value = withNeeded(ticked.value, ticked.value, needs.value, shown.value)
  }

  return { notes, missing, tick, complete }
}
