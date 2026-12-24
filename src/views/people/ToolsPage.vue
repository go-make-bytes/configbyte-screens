<script setup lang="ts">
// Every tool an assistant has: what it does, whether it only reads, which boxes
// it needs and which roles hold them, by what is saved. A box leads to the role
// an assistant starts with, at that box. Nothing here is read beyond what the
// screen already holds.
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { foldForFind, PageHeader, TextField } from 'uibyte'

import { boxesOf, findTools, opening, rolesHolding } from '../../lib/assistantTools'
import type { AssistantTool } from '../../options'
import { PEOPLE_ASSISTANTS, PEOPLE_ROLE } from '../../routes'
import { usePeople, type Role } from '../../stores/people'
import { useAssistantTools } from './useAssistantTools'

const { t } = useI18n()
const people = usePeople()
const router = useRouter()
const { groups, boxName, shortName } = useAssistantTools()
const w = (key: string) => `configbyte.people.tools.${key}`

const query = ref('')
const found = computed(() => findTools(groups.value, query.value, boxName, foldForFind))

/** The role an assistant starts with, where a box pressed here is shown. */
const start = computed(() => people.roles.find((r) => r.seed === 'assistant'))

function showBox(box: string) {
  if (!start.value) return
  people.jumpBox = box
  void router.push({ name: PEOPLE_ROLE, params: { id: start.value.id } })
}

/** The lines naming the roles: all of a tool's boxes, and for a tool with parts, those holding less. */
function roleLines(tool: AssistantTool): { key: string; roles: Role[] }[] {
  if (!boxesOf(tool).length) return []
  const { full, some } = rolesHolding(tool, people.roles)

  return [{ key: tool.parts?.length ? 'inAll' : 'in', roles: full }, ...(some.length ? [{ key: 'inSome', roles: some }] : [])]
}

/** A tool's uses in their order, each once with all the boxes it needs besides. */
function usesOf(tool: AssistantTool): { for: string; boxes: string[] }[] {
  const uses: { for: string; boxes: string[] }[] = []
  for (const p of tool.parts ?? []) {
    const same = uses.find((u) => u.for === p.for)
    if (same) same.boxes.push(p.box)
    else uses.push({ for: p.for, boxes: [p.box] })
  }

  return uses
}

const perm =
  'rounded-chip text-left underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus disabled:no-underline'
</script>

<template>
  <div class="@container mt-5" data-page="assistant-tools">
    <PageHeader
      :level="2"
      :title="t(w('title'))"
      :subtitle="t(w('lead'))"
      :back="{ label: t('configbyte.people.tabs.assistants'), linkProps: { to: { name: PEOPLE_ASSISTANTS } } }"
      :link-component="RouterLink"
    />

    <p v-if="!people.services.length" role="alert" class="mt-3 text-[13px] text-status-late-fg" data-note="tools-unread">{{ t(w('unread')) }}</p>
    <template v-else>
      <TextField v-model="query" type="search" :aria-label="t(w('find'))" :placeholder="t(w('find'))" autocomplete="off" class="mt-3.5 max-w-[320px] @max-[720px]:max-w-full" data-filter="tools" />

      <p v-if="!found.length" role="status" class="mt-4 text-[13.5px] text-muted-strong" data-note="no-tool">{{ t(w('none')) }}</p>

      <section v-for="g in found" :key="g.key" class="mt-3.5 overflow-hidden rounded-card border border-line bg-surface" :data-group="g.key">
        <h3 class="bg-band px-[18px] py-[11px] text-[14.5px] font-semibold @max-[720px]:px-3">{{ g.title }}</h3>
        <ul>
          <li
            v-for="tool in g.tools"
            :key="tool.key"
            class="grid grid-cols-[minmax(0,1.15fr)_96px_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-line px-[18px] py-[11px] text-[13.5px] @max-[720px]:grid-cols-[minmax(0,1fr)] @max-[720px]:gap-y-1.5 @max-[720px]:px-3"
            :data-tool="tool.key"
          >
            <div class="min-w-0">
              <b class="font-semibold">{{ tool.name }}</b>
              <p class="mt-0.5 text-[12.5px] text-muted-strong">{{ tool.does }}</p>
            </div>
            <div>
              <span class="inline-block whitespace-nowrap rounded-full border border-line px-2 py-px text-[11.5px]" data-mode>
                {{ tool.reads ? t(w('reads')) : t(w('changes')) }}
              </span>
            </div>
            <div class="min-w-0 text-[12.5px]">
              <p v-if="!boxesOf(tool).length" data-need>{{ t(w('free')) }}</p>
              <template v-else>
                <p v-if="tool.all?.length" data-need>
                  <span class="text-muted-strong">{{ tool.all.length > 1 ? t(w('allOf')) : t(w('one')) }}: </span>
                  <template v-for="(box, i) in tool.all" :key="box">
                    <span v-if="i" class="text-muted-strong"> + </span>
                    <button type="button" :class="perm" :disabled="!start" :data-perm="box" @click="showBox(box)">«{{ shortName(box) }}»</button>
                  </template>
                </p>
                <p v-for="u in usesOf(tool)" :key="u.for" class="mt-[3px]" data-part>
                  <span class="text-muted-strong">{{ opening(u.for) }}: </span>
                  <template v-for="(box, i) in u.boxes" :key="box">
                    <span v-if="i" class="text-muted-strong"> + </span>
                    <button type="button" :class="perm" :disabled="!start" :data-perm="box" @click="showBox(box)">«{{ shortName(box) }}»</button>
                  </template>
                </p>
              </template>
              <p v-for="line in roleLines(tool)" :key="line.key" class="mt-[5px]" :data-roles="line.key">
                <span class="text-muted-strong">{{ t(w(line.key)) }}: </span>
                <template v-if="line.roles.length">
                  <template v-for="(r, i) in line.roles" :key="r.id">
                    <template v-if="i">, </template>
                    <RouterLink
                      :to="{ name: PEOPLE_ROLE, params: { id: r.id } }"
                      class="rounded-chip text-status-ontrack-fg underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                      >{{ r.name }}</RouterLink
                    >
                  </template>
                </template>
                <template v-else>{{ t(w('nowhere')) }}</template>
              </p>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
