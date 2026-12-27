<script setup lang="ts">
// People & access: who is in the workspace and what each person holds across it,
// the workspace's own roles and their boxes, and its user types. Everything is
// read from and written to the membership register through the coordinator; the
// register judges every act.
//
// What is open lives in the address: a tab, and a person, a role or a user type
// within it, so a link, a refresh and Back keep it. The lists are read once a
// visit, and an act reads again only the list it changed.
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Button, PageHeader, Tabs, type TabItem } from 'uibyte'

import { useAdminOptions } from '../options'
import {
  PEOPLE_ACCESS,
  PEOPLE_ASSISTANT,
  PEOPLE_ASSISTANT_TOOLS,
  PEOPLE_ASSISTANTS,
  PEOPLE_ROLE,
  PEOPLE_ROLE_NEW,
  PEOPLE_ROLES,
  PEOPLE_USER,
  PEOPLE_USER_TYPE,
  PEOPLE_USER_TYPE_NEW,
  PEOPLE_USER_TYPES,
} from '../routes'
import { usePeople } from '../stores/people'
import { useAdminSession } from '../stores/session'
import AssistantsList from './people/AssistantsList.vue'
import RolePage from './people/RolePage.vue'
import RolesList from './people/RolesList.vue'
import ToolsPage from './people/ToolsPage.vue'
import UsersList from './people/UsersList.vue'
import UserTypePage from './people/UserTypePage.vue'
import UserTypesList from './people/UserTypesList.vue'

const { t } = useI18n()
const options = useAdminOptions()
const session = useAdminSession()
const people = usePeople()
const route = useRoute()
const router = useRouter()
const w = (key: string) => `configbyte.people.${key}`

type Tab = 'users' | 'roles' | 'types' | 'assistants'
type Place = 'users' | 'user' | 'roles' | 'role' | 'types' | 'type' | 'assistants' | 'assistant' | 'tools'

const first = (value: unknown) => String((Array.isArray(value) ? value[0] : value) ?? '')
const id = computed(() => first(route.params.id))

/** Where in People & access the address is. */
const place = computed<Place>(() => {
  switch (route.name) {
    case PEOPLE_USER:
      return 'user'
    case PEOPLE_ROLES:
      return 'roles'
    case PEOPLE_ROLE:
    case PEOPLE_ROLE_NEW:
      return 'role'
    case PEOPLE_USER_TYPES:
      return 'types'
    case PEOPLE_USER_TYPE:
    case PEOPLE_USER_TYPE_NEW:
      return 'type'
    // A deployment without assistants has no such place: the address opens the Users list.
    case PEOPLE_ASSISTANTS:
      return options.assistants ? 'assistants' : 'users'
    case PEOPLE_ASSISTANT:
      return options.assistants ? 'assistant' : 'users'
    // A host that lists no tools has no such page: the address is an assistant nobody holds.
    case PEOPLE_ASSISTANT_TOOLS:
      return !options.assistants ? 'users' : options.assistantTools ? 'tools' : 'assistants'
    default:
      return 'users'
  }
})
const tab = computed<Tab>(
  () =>
    (
      { users: 'users', user: 'users', roles: 'roles', role: 'roles', types: 'types', type: 'types', assistants: 'assistants', assistant: 'assistants', tools: 'assistants' } as const
    )[place.value],
)

/** The people whose access is not revoked: persons, never the services acting here. */
const present = computed(() => people.people.filter((m) => m.status !== 'revoked').length)
/** A count is said only once the lists are read. */
const tag = (n: number) => (people.loaded ? String(n) : undefined)

const tabs = computed<TabItem[]>(() => [
  { key: 'users', label: t(w('tabs.users')), tag: tag(present.value) },
  { key: 'roles', label: t(w('tabs.roles')), tag: tag(people.roles.length) },
  { key: 'types', label: t(w('tabs.types')), tag: tag(people.userTypes.length) },
  ...(options.assistants ? [{ key: 'assistants', label: t(w('tabs.assistants')), tag: tag(people.liveAssistants) }] : []),
])

const lists: Record<Tab, string> = { users: PEOPLE_ACCESS, roles: PEOPLE_ROLES, types: PEOPLE_USER_TYPES, assistants: PEOPLE_ASSISTANTS }

/** Whether the invitation form is open. */
const inviting = ref(false)
/** Whether the form that adds an assistant is open. */
const adding = ref(false)

function choose(key: string) {
  people.said = null
  inviting.value = false
  adding.value = false
  void router.push({ name: lists[key as Tab] })
}

/** Open the form that adds an assistant, on the list: an assistant open beside it gives way. */
function add() {
  people.said = null
  adding.value = true
  if (place.value === 'assistant') void router.push({ name: PEOPLE_ASSISTANTS })
}

/** Open the invitation form, on the list: a person open beside it gives way. */
function invite() {
  people.said = null
  inviting.value = true
  if (place.value === 'user') void router.push({ name: PEOPLE_ACCESS })
}

/**
 * The tabs say nothing when the chosen one is pressed, yet from a person's, a
 * role's or a user type's page that press means the tab's list. Enter and Space
 * on a tab fire a click too, so this hears them all.
 */
function pressed(ev: MouseEvent) {
  const button = (ev.target as Element | null)?.closest?.('[role="tab"]')
  if (!button || button.getAttribute('aria-selected') !== 'true') return
  if (place.value !== 'user' && place.value !== 'role' && place.value !== 'type' && place.value !== 'assistant' && place.value !== 'tools') return
  choose(tab.value)
}

/** Why the people could not be read, in words: never a code, never an exception's text. */
const failure = computed(() => {
  switch (people.failed) {
    case 'unanswered':
      return t(w('failedUnanswered'))
    case 'notAdministrator':
      return t(w('refused.notAdministrator'))
    default:
      return people.failedReason ? t(w('failed'), { reason: people.failedReason }) : t(w('failedPlain'))
  }
})

/** Everyone not revoked, the administrators among them, and the services acting here. */
const counts = computed(() => {
  const administrators = people.administrators.filter((m) => m.kind === 'person').length
  const services = people.machines.length

  return [
    t(w('head.people'), { n: present.value }, present.value),
    t(w('head.administrators'), { n: administrators }, administrators),
    t(w('head.services'), { n: services }, services),
  ].join(' · ')
})

// A person opened takes the form's place; what was typed in it goes with it. So
// does an assistant opened, for the form that adds one.
watch(place, (now) => {
  if (now !== 'users') inviting.value = false
  if (now !== 'assistants') adding.value = false
})

watch(
  () => route.name === PEOPLE_ASSISTANT_TOOLS && place.value === 'assistants',
  (nowhere) => {
    if (nowhere) void router.replace({ name: PEOPLE_ASSISTANTS })
  },
  { immediate: true },
)

// The visit starts before any part of the page is set up, so a part never asks for something the start
// then forgets. `read` is set once this visit has had its answer: until then the lists are the last
// visit's, good enough to show and not to draw a form from, which would be saved over what changed since.
const read = ref(false)
if (options.register && session.me) {
  people.said = null
  void people.open({ section: options.register, tenant: session.me.tenant }).then(() => (read.value = true))
}

// An address naming something the lists do not hold opens the list it belongs to.
watch(
  [() => people.loaded, read, place, id],
  () => {
    if (!people.loaded || !read.value) return
    if (place.value === 'user' && !people.people.some((m) => m.id === id.value)) void router.replace({ name: PEOPLE_ACCESS })
    else if (place.value === 'role' && route.name === PEOPLE_ROLE && !people.roles.some((r) => r.id === id.value)) {
      void router.replace({ name: PEOPLE_ROLES })
    } else if (place.value === 'type' && route.name === PEOPLE_USER_TYPE && !people.userTypes.some((u) => u.id === id.value)) {
      void router.replace({ name: PEOPLE_USER_TYPES })
    }
  },
  { immediate: true },
)
</script>

<template>
  <section class="@container/page mx-auto max-w-6xl px-8 py-8">
    <PageHeader
      :eyebrow="t('configbyte.frame.shell.workspace')"
      :title="t(w('title'))"
      :subtitle="people.loaded && !people.failed ? counts : undefined"
    >
      <template v-if="tab === 'users' && people.loaded && !people.failed" #actions>
        <Button size="sm" data-act="invite-open" @click="invite">{{ t(w('users.invite.open')) }}</Button>
      </template>
      <!-- While there is none, the empty list holds the one button. -->
      <template v-else-if="tab === 'assistants' && place !== 'tools' && people.loaded && !people.failed && people.liveAssistants > 0 && !adding" #actions>
        <Button size="sm" data-act="assistant-add-open" @click="add">{{ t(w('assistants.add.open')) }}</Button>
      </template>
    </PageHeader>

    <Tabs class="mt-5" :tabs="tabs" :model-value="tab" :label="t(w('title'))" @update:model-value="choose" @click="pressed" />

    <p v-if="people.loading && !people.loaded" role="status" class="mt-6 text-muted-strong">{{ t(w('loading')) }}</p>
    <p v-else-if="people.failed" role="alert" class="mt-6 text-status-late-fg" data-state="failed">
      {{ failure }}
    </p>
    <template v-else-if="people.loaded">
      <p v-if="(place === 'role' || place === 'type') && !read" role="status" class="mt-6 text-muted-strong">{{ t(w('loading')) }}</p>
      <UsersList
        v-else-if="place === 'users' || place === 'user'"
        :open-id="place === 'user' ? id : ''"
        :inviting="inviting"
        @close-invite="inviting = false"
      />
      <RolesList v-else-if="place === 'roles'" />
      <RolePage v-else-if="place === 'role'" :role-id="route.name === PEOPLE_ROLE ? id : ''" />
      <UserTypesList v-else-if="place === 'types'" />
      <ToolsPage v-else-if="place === 'tools'" />
      <AssistantsList
        v-else-if="place === 'assistants' || place === 'assistant'"
        :open-id="place === 'assistant' ? id : ''"
        :adding="adding"
        @add="add"
        @close-add="adding = false"
      />
      <UserTypePage v-else :type-id="route.name === PEOPLE_USER_TYPE ? id : ''" />
    </template>
  </section>
</template>
