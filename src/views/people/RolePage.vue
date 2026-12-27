<script setup lang="ts">
// One role, on a page of its own: its name, what it is for, and its boxes in the
// groups and words the services declare. The ticks are saved as one act, so a box
// just ticked says what it hands out before Save, and nothing changes for anyone
// until then. Setting the workspace up is never a role's, so no setup box is
// offered: it comes only with the Administrator checkbox.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { Button, ConfirmAsk, PageHeader, TextField } from 'uibyte'

import SaidLine from '../../components/SaidLine.vue'
import { lacking, markedBoxes, toolsNeeding } from '../../lib/assistantTools'
import { fieldFamilies, sameSet, wholeSet, type Box, type ShownGroup } from '../../lib/boxes'
import { useAdminOptions, type FieldBox } from '../../options'
import { PEOPLE_ROLE, PEOPLE_ROLE_NEW, PEOPLE_ROLES } from '../../routes'
import { usePeople } from '../../stores/people'
import RoleBoxTools from './RoleBoxTools.vue'
import ToolsLink from './ToolsLink.vue'
import ToolStar from './ToolStar.vue'
import { useAssistantTools } from './useAssistantTools'
import { useBoxes } from './useBoxes'
import { useLeaveAsk } from './useLeaveAsk'
import { useNeeds } from './useNeeds'

/** The role open: its id, or empty for one being made. */
const props = defineProps<{ roleId: string }>()

const { t } = useI18n()
const options = useAdminOptions()
const people = usePeople()
const router = useRouter()
const { roleGroups } = useBoxes()
const w = (key: string) => `configbyte.people.roles.${key}`

const creating = computed(() => props.roleId === '')
const role = computed(() => (creating.value ? undefined : people.roles.find((r) => r.id === props.roleId)))
const saved = computed(() => new Set(role.value?.permissions ?? []))

const groups = computed<ShownGroup[]>(() => roleGroups(saved.value))
const shown = computed(() => new Set(groups.value.flatMap((g) => g.boxes.map((b) => b.name))))
/** What the role holds among the boxes this page shows. */
const savedShown = computed(() => new Set([...saved.value].filter((n) => shown.value.has(n))))

const name = ref('')
const description = ref('')
const ticked = ref(new Set<string>())

/** What the form was last drawn from or saved as. "Unsaved" is measured against this, never against the list read since. */
const drawnFrom = ref({ name: '', description: '', ticks: new Set<string>() })

function reset() {
  drawnFrom.value = { name: role.value?.name ?? '', description: role.value?.description ?? '', ticks: new Set(savedShown.value) }
  name.value = drawnFrom.value.name
  description.value = drawnFrom.value.description
  ticked.value = new Set(drawnFrom.value.ticks)
}

// Draw the page from the role once the boxes are known; a role just made takes the place of the form that made it.
watch([() => props.roleId, () => people.fieldsSettled], reset, { immediate: true })

// Another role opened: nothing said about the last one stays. A role just made keeps the line that says so.
watch(
  () => props.roleId,
  (_now, was) => {
    if (was !== '') people.said = null
  },
)

onMounted(() => {
  people.said = null
  void people.ensureFields(options.roles?.fields)
  void people.readSettings(options.roles?.settings ?? [])
})

function boxLabel(box: Box): string {
  return box.field ? t(w('fieldBox'), { field: box.field.name }) : box.label
}

const { notes, missing, tick, complete } = useNeeds(() => groups.value.flatMap((g) => g.boxes), ticked, boxLabel)

/**
 * What a field's box hands out, said before Save: under a box just ticked, and
 * under one already held whose sentence the other ticks have changed.
 */
function guard(box: Box): string {
  const field: FieldBox | undefined = box.field
  if (!field || !options.roles?.guard || !ticked.value.has(box.name)) return ''
  const now = options.roles.guard(field, [...ticked.value])
  if (!now) return ''
  if (saved.value.has(box.name)) {
    const before = options.roles.guard(field, [...saved.value])
    if (before && before.key === now.key && JSON.stringify(before.values ?? {}) === JSON.stringify(now.values ?? {})) return ''
  }

  return t(now.key, { field: field.name, ...(now.values ?? {}) })
}

const boxesChanged = computed(() => !sameSet(ticked.value, drawnFrom.value.ticks))
const wordsChanged = computed(() => name.value.trim() !== drawnFrom.value.name || description.value.trim() !== drawnFrom.value.description)
/** Each box ticked or unticked is one change; the name and what it is for together are one more. */
const changes = computed(() => {
  let n = wordsChanged.value ? 1 : 0
  for (const b of shown.value) if (ticked.value.has(b) !== drawnFrom.value.ticks.has(b)) n += 1

  return n
})
const canSave = computed(() => name.value.trim() !== '' && (creating.value || changes.value > 0 || missing.value))

function cancel() {
  reset()
  people.said = null
}

async function save() {
  complete()
  /** The role this save is of: another may be open by the time it is answered. */
  const at = props.roleId
  const permissions = wholeSet({
    shown: shown.value,
    ticked: ticked.value,
    held: role.value?.permissions ?? [],
    fieldBoxes: people.fields ? people.fields.map((f) => f.permission) : null,
    families: fieldFamilies(people.services),
  })
  const sent = { name: name.value.trim(), description: description.value.trim(), ticks: new Set([...permissions].filter((n) => shown.value.has(n))) }
  const id = await people.saveRole({
    id: role.value?.id ?? '',
    name: sent.name,
    was: drawnFrom.value.name,
    description: sent.description,
    wasDescription: drawnFrom.value.description,
    permissions,
    changed: creating.value ? permissions.length > 0 : boxesChanged.value || !sameSet(permissions, saved.value),
  })
  // What was sent is what the register holds now, whether or not the list could be read again.
  const here = !!id && props.roleId === at
  if (here) drawnFrom.value = sent
  const meanwhile = here ? landed() : null
  // A role just made is saved, though this form still holds what was typed: moving to its page asks nothing.
  if (id && creating.value) await pass(() => router.replace({ name: PEOPLE_ROLE, params: { id } }))
  await meanwhile?.()
}

// A role that is gone, just deleted say, has nothing left to keep.
const { askedFor, pass, leave, stay, landed } = useLeaveAsk([PEOPLE_ROLE, PEOPLE_ROLE_NEW], () => (creating.value || !!role.value) && changes.value > 0)

async function remove() {
  const gone = role.value
  if (!gone) return
  // A setting of the host's that names this role is a place the register keeps it: it refuses, and the setting says so.
  const holds = options.roles?.settings?.find((s) => people.settings[s.key]?.roleId === gone.id)?.holds
  // Deleted, so its unsaved ticks are nothing to ask about, also when the roles could not be read again.
  if (await people.deleteRole(gone, holds)) await pass(() => router.push({ name: PEOPLE_ROLES }))
}

const tickedIn = (g: ShownGroup) => g.boxes.filter((b) => ticked.value.has(b.name)).length
const fresh = (b: Box) => ticked.value.has(b.name) && !drawnFrom.value.ticks.has(b.name)

const subtitle = computed(() => {
  const kind = !creating.value && role.value?.seed ? t(w('shipped')) : t(w('made'))

  return `${kind} · ${t(w('boxesOf'), { n: ticked.value.size, m: shown.value.size })}`
})

// What the assistants' tools need, when the host lists them: marks, a list of the
// tools under a box, a line for a box still lacking, and a switch hiding the rest.
const { enabled: toolsOn, tools, shortName } = useAssistantTools()
const tw = (key: string) => `configbyte.people.tools.${key}`
const uid = useId()
const marked = computed(() => markedBoxes(tools.value))
/** The sentence above the groups, cut where the mark's glyph goes. */
const explain = computed(() => t(tw('explain')).split('✦'))
const onlyMarked = ref(false)
const openList = ref(new Set<string>())
const flashed = ref('')
const card = ref<HTMLElement | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined

/**
 * With the switch on a row stays when it is marked, and also when the needs have something to say of it,
 * name it when it is ticked, or have just ticked it, so that nothing a tick brought with it is saved unseen.
 */
const neededBoxes = computed(() => new Set(Object.values(options.roles?.needs ?? {})))
/** The boxes a row's note names as needing it. */
const named = computed(() => new Set([...notes.value.values()].flatMap((n) => n.by)))
const kept = (b: Box) =>
  marked.value.has(b.name) || notes.value.has(b.name) || (ticked.value.has(b.name) && named.value.has(b.name)) || (fresh(b) && neededBoxes.value.has(b.name))

/** The groups with the rows the switch leaves; a group with none is not drawn. */
const drawn = computed(() =>
  groups.value
    .map((g) => ({ ...g, rows: onlyMarked.value ? g.boxes.filter(kept) : g.boxes }))
    .filter((g) => g.rows.length > 0),
)
const markedIn = (g: ShownGroup) => g.boxes.filter((b) => marked.value.has(b.name))
const markCount = (g: ShownGroup) => ({ n: markedIn(g).filter((b) => ticked.value.has(b.name)).length, of: markedIn(g).length })

function toggleList(name: string) {
  const next = new Set(openList.value)
  if (!next.delete(name)) next.add(name)
  openList.value = next
}

/** Move to a box: open its group, mark its row for a moment and give its checkbox the focus. No tick changes. */
async function jump(name: string) {
  await nextTick()
  const row = [...(card.value?.querySelectorAll<HTMLElement>('[data-box]') ?? [])].find((el) => el.dataset.box === name)
  if (!row) return
  const group = row.closest('details')
  if (group) group.open = true
  flashed.value = name
  // At once, never an animated scroll, so nothing moves for someone who asked for no motion.
  row.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  row.querySelector('input')?.focus({ preventScroll: true })
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flashed.value = ''), 2500)
}

/** A box asked for from another page, moved to once the boxes are drawn. */
function jumpIfAsked() {
  const name = people.jumpBox
  if (!name || !people.fieldsSettled) return
  people.jumpBox = ''
  void jump(name)
}
onMounted(jumpIfAsked)
watch(() => people.fieldsSettled, jumpIfAsked, { flush: 'post' })
onBeforeUnmount(() => clearTimeout(flashTimer))

// Another role opened: the switch and the open lists are not kept.
watch(
  () => props.roleId,
  () => {
    onlyMarked.value = false
    openList.value = new Set()
    flashed.value = ''
  },
)
</script>

<template>
  <div ref="card" class="@container mt-5 max-w-[1040px]" data-role-card>
    <PageHeader
      :level="2"
      :title="creating ? t(w('new')) : (role?.name ?? '')"
      :subtitle="people.fieldsSettled ? subtitle : undefined"
      :back="{ label: t('configbyte.people.tabs.roles'), linkProps: { to: { name: PEOPLE_ROLES } } }"
      :link-component="RouterLink"
    />

    <p v-if="!people.fieldsSettled" role="status" class="mt-4 text-muted-strong">{{ t(w('reading')) }}</p>
    <template v-else>
      <div class="mt-3.5 flex flex-wrap items-center gap-2">
        <Button size="sm" :disabled="!canSave" data-act="save-role" @click="save">{{ t(w('save')) }}</Button>
        <Button size="sm" variant="outline" :disabled="changes === 0" data-act="cancel-role" @click="cancel">{{ t(w('cancel')) }}</Button>
        <Button v-if="role && !role.seed" size="sm" variant="outline" class="text-status-late-fg" data-act="delete-role" @click="remove">
          {{ t(w('delete')) }}
        </Button>
      </div>

      <ConfirmAsk
        v-if="askedFor"
        :key="askedFor"
        class="mt-3"
        :question="t(w('leaveAsk'))"
        :confirm-label="t(w('leaveDo'))"
        :keep-label="t(w('leaveKeep'))"
        danger
        data-ask="leave"
        @confirm="leave"
        @keep="stay"
      />

      <SaidLine v-if="people.said" :said="people.said" class="mt-3" />

      <div class="mt-4 grid gap-3.5 rounded-card border border-line bg-surface px-[18px] py-4">
        <TextField id="role-name" v-model="name" :label="t(w('name'))" :placeholder="t(w('namePlaceholder'))" class="max-w-[520px]" />
        <TextField
          id="role-for"
          v-model="description"
          :label="t(w('for'))"
          :hint="t(w('forHint'))"
          :placeholder="t(w('forPlaceholder'))"
          class="max-w-[520px]"
        />
      </div>

      <div class="mt-3.5 flex max-w-[96ch] flex-col gap-1.5 text-[12.5px] text-muted-strong">
        <p class="border-l-2 border-line py-px pl-2.5">{{ t(w('administrators')) }}</p>
        <p class="border-l-2 border-line py-px pl-2.5">{{ t(w('noSetup')) }}</p>
      </div>

      <p v-if="!people.services.length" role="alert" class="mt-3 text-[13px] text-status-late-fg">{{ t(w('noVocabulary')) }}</p>
      <p v-if="people.fields === null" class="mt-3 text-[12.5px] text-muted-strong" data-note="fields-unread">{{ t(w('fieldsUnread')) }}</p>

      <p v-if="changes" role="status" class="mt-3.5 text-[13px] text-status-blocked-fg" data-note="unsaved">
        {{ t(w('pending'), { n: changes }, changes) }}
      </p>

      <div
        v-if="toolsOn && people.services.length"
        class="mt-3.5 flex flex-wrap items-center justify-between gap-x-[18px] gap-y-2 rounded-card border border-line bg-band px-3.5 py-2.5 text-[13px] text-muted-strong"
        data-block="tool-marks"
      >
        <p class="max-w-[72ch] flex-[1_1_20rem]">
          <template v-for="(part, i) in explain" :key="i"><template v-if="i"><ToolStar class="align-[-1px] text-ink" /><span class="sr-only">✦</span></template>{{ part }}</template>
          {{ ' ' }}<ToolsLink :label="t(tw('all'))" />
        </p>
        <label class="inline-flex cursor-pointer items-center gap-2 text-ink">
          <input
            v-model="onlyMarked"
            type="checkbox"
            role="switch"
            class="relative m-0 h-[18px] w-8 shrink-0 cursor-pointer appearance-none rounded-full bg-status-idle after:absolute after:left-0.5 after:top-0.5 after:size-[14px] after:rounded-full after:bg-surface after:content-[''] checked:bg-ink checked:after:left-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            data-switch="only-marked"
          />
          {{ t(tw('only')) }}
        </label>
      </div>

      <details
        v-for="g in drawn"
        :key="g.key"
        class="mt-3 overflow-hidden rounded-card border border-line bg-surface"
        :open="onlyMarked || tickedIn(g) > 0 || g.key.startsWith('fields-') || g.rows.some((b) => notes.has(b.name))"
      >
        <summary class="cursor-pointer px-[18px] py-3 @max-[560px]:px-3">
          <span class="text-[14.5px] font-semibold">{{ g.title }}</span>
          <small class="ml-3 font-mono text-[11.5px] font-normal" :class="tickedIn(g) > 0 ? 'text-status-ontrack-fg' : 'text-muted'">
            {{ t(w('ticked'), { n: tickedIn(g), of: g.boxes.length }) }}
          </small>
          <span v-if="markedIn(g).length" class="ml-3 inline-block whitespace-nowrap rounded-full border border-line bg-band px-2 font-mono text-[11.5px]" data-mark-count>
            <span aria-hidden="true"><ToolStar class="align-[-1px]" /> {{ t(tw('count'), markCount(g)) }}</span>
            <span class="sr-only">{{ t(tw('groupMarks'), markCount(g)) }}</span>
          </span>
        </summary>
        <div
          v-for="(b, i) in g.rows"
          :key="b.name"
          class="border-t border-line px-[18px] text-[13.5px] @max-[560px]:px-3"
          :class="[
            fresh(b) ? 'bg-status-ontrack-bg/20' : '',
            flashed === b.name ? '!bg-status-blocked-bg outline outline-2 -outline-offset-[3px] outline-ink' : '',
          ]"
          :data-box="b.name"
          :data-marked-row="flashed === b.name ? '' : undefined"
        >
          <div class="flex items-start gap-2.5">
            <label class="flex min-w-0 flex-1 items-start gap-2.5 py-[9px]">
              <input
                type="checkbox"
                class="mt-1 aria-disabled:cursor-default aria-disabled:opacity-50"
                :checked="ticked.has(b.name)"
                :aria-disabled="notes.get(b.name)?.held || undefined"
                :aria-describedby="notes.get(b.name) ? `${uid}-why-${b.name}` : undefined"
                @click="notes.get(b.name)?.held && $event.preventDefault()"
                @change="tick(b.name, ($event.target as HTMLInputElement).checked)"
              />
              <span class="min-w-0">
                {{ boxLabel(b) }}
                <small v-if="b.retired" class="ml-1 text-faint">{{ t(w('retired')) }}</small>
                <span
                  v-if="notes.get(b.name)"
                  :id="`${uid}-why-${b.name}`"
                  class="mt-0.5 block text-[12.5px]"
                  :class="notes.get(b.name)!.held ? 'text-muted-strong' : 'text-status-blocked-fg'"
                  data-need-why
                >
                  {{ notes.get(b.name)!.text }}
                </span>
                <span
                  v-if="guard(b)"
                  class="mt-1 block rounded-chip border border-status-approaching-border bg-status-approaching-bg px-2 py-1 text-[12.5px] text-status-approaching-fg"
                  data-guard
                >
                  {{ guard(b) }}
                </span>
              </span>
            </label>
            <span v-if="marked.has(b.name)" class="inline-flex shrink-0 items-center gap-2 whitespace-nowrap py-[7px]">
              <span class="inline-flex text-ink" :title="t(tw('mark'))" data-tool-mark>
                <ToolStar />
                <span class="sr-only">{{ t(tw('mark')) }}</span>
              </span>
              <button
                type="button"
                class="inline-flex size-[22px] items-center justify-center rounded-full border bg-surface font-mono text-[12px] font-bold hover:border-ink hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                :class="openList.has(b.name) ? 'border-ink text-ink' : 'border-line text-muted-strong'"
                :aria-expanded="openList.has(b.name)"
                :aria-controls="`${uid}-${g.key}-${i}`"
                :aria-label="t(tw('ask'), { box: boxLabel(b) })"
                data-act="box-tools"
                @click="toggleList(b.name)"
              >
                i
              </button>
            </span>
          </div>
          <RoleBoxTools
            v-if="marked.has(b.name)"
            :box="b.name"
            :list-id="`${uid}-${g.key}-${i}`"
            :open="openList.has(b.name)"
            :tools="toolsNeeding(tools, b.name)"
            :lacks="lacking(tools, b.name, ticked)"
            :ticks="ticked"
            :short-name="shortName"
            @jump="jump"
          />
        </div>
      </details>
    </template>
  </div>
</template>
