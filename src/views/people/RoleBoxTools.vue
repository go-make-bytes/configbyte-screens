<script setup lang="ts">
// What one box's row says of an assistant's tools: the line naming a box a tool
// still lacks, and, once asked, the list of the tools that need this box. It only
// draws; it never changes a tick.
import { useI18n } from 'vue-i18n'

import { besides, opening, type Lack } from '../../lib/assistantTools'
import type { AssistantTool } from '../../options'
import ToolStar from './ToolStar.vue'

defineProps<{
  box: string
  listId: string
  open: boolean
  /** The tools that need the box. */
  tools: AssistantTool[]
  lacks: Lack[]
  ticks: Set<string>
  shortName: (box: string) => string
}>()
const emit = defineEmits<{ jump: [box: string] }>()

const { t } = useI18n()
const w = (key: string) => `configbyte.people.tools.${key}`
</script>

<template>
  <p v-for="l in lacks" :key="l.box" class="ml-[23px] flex items-baseline gap-1.5 pb-[9px] text-[12.5px] text-status-blocked-fg" data-lack>
    <ToolStar class="mt-1 self-start" />
    <span class="min-w-0">
      <span class="sr-only">{{ t(w('mark')) }}. </span>{{ l.names.join(', ') }}: {{ t(w('lack')) }}
      <button
        type="button"
        class="rounded-chip text-left underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
        :data-jump="l.box"
        @click="emit('jump', l.box)"
      >
        «{{ shortName(l.box) }}»
      </button>
    </span>
  </p>
  <div v-show="open" :id="listId" class="mb-[9px] ml-[23px] max-w-[80ch] rounded-r-chip border-l-[3px] border-line bg-band" data-tool-list>
    <template v-if="open">
      <p :id="`${listId}-h`" class="border-b border-line px-3 pb-[7px] pt-[9px] text-[12.5px] text-muted-strong">{{ t(w('listHead')) }}</p>
      <ul :aria-labelledby="`${listId}-h`">
        <li v-for="tool in tools" :key="tool.key" class="flex flex-col gap-0.5 border-t border-line px-3 py-[7px] text-[12.5px] text-muted-strong first:border-t-0" :data-tool="tool.key">
          <b class="font-semibold text-ink">{{ tool.name }}</b>
          <span v-if="besides(tool, box).only" data-only>{{ t(w('onlyFor'), { for: besides(tool, box).only }) }}</span>
          <span v-for="need in besides(tool, box).needs" :key="`${need.for ?? ''}:${need.box}`" data-need>
            {{ need.for ? t(w('partAlso'), { for: opening(need.for) }) : t(w('also')) }} «{{ shortName(need.box) }}»:
            <span
              class="inline-block whitespace-nowrap rounded-full border px-[7px]"
              :class="ticks.has(need.box) ? 'border-status-ontrack text-status-ontrack-fg' : 'border-dashed border-muted text-ink'"
            >
              {{ ticks.has(need.box) ? t(w('on')) : t(w('off')) }}
            </span>
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>
