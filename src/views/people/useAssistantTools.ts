// The host's list of an assistant's tools, as this workspace has it: only what
// the boxes offered here allow, in the reader's language. The role's page and the
// page of the tools both draw from this.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { shownGroups, shortBoxName } from '../../lib/assistantTools'
import { useAdminOptions } from '../../options'
import { useBoxes } from './useBoxes'

export function useAssistantTools() {
  const { locale } = useI18n()
  const options = useAdminOptions()
  const { roleGroups } = useBoxes()

  /** Whether the host gave a list, in a deployment that has assistants. */
  const enabled = computed(() => !!options.assistants && !!options.assistantTools)

  /** The name of each box the roles screen offers this workspace. */
  const boxNames = computed(() => new Map(roleGroups([]).flatMap((g) => g.boxes.filter((b) => !b.field).map((b) => [b.name, b.label] as const))))

  const groups = computed(() => {
    if (!enabled.value) return []
    // The host words its list in the reader's language, so a change of language reads it again.
    void locale.value

    return shownGroups(options.assistantTools!(), new Set(boxNames.value.keys()))
  })
  const tools = computed(() => groups.value.flatMap((g) => g.tools))

  const boxName = (box: string) => boxNames.value.get(box) ?? ''
  const shortName = (box: string) => shortBoxName(boxName(box))

  return { enabled, groups, tools, boxName, shortName }
}
