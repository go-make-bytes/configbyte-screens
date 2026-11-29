<script setup lang="ts">
// The contacts printed on the documents a person prepares: their position, phone and e-mail, set by an
// administrator. Each is checked in the browser before anything is sent; the register checks again and
// may name the field it refused.
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, TextField } from 'uibyte'

import SaidLine from '../../components/SaidLine.vue'
import { CONTACT_FIELDS, CONTACT_MAX, contactProblem, type ContactField } from '../../lib/people'
import { usePeople, type Member } from '../../stores/people'

const props = defineProps<{ member: Member }>()

const { t } = useI18n()
const people = usePeople()
const w = (key: string) => `configbyte.people.users.contacts.${key}`

const held = (m: Member) => ({ position: m.contacts?.position ?? '', phone: m.contacts?.phone ?? '', email: m.contacts?.email ?? '' })

const draft = reactive(held(props.member))
const saving = ref(false)

function take(from: Record<ContactField, string>) {
  for (const f of CONTACT_FIELDS) draft[f] = from[f]
}

// Another person opened: their contacts, not what was typed for the last.
watch(
  () => props.member.id,
  () => take(held(props.member)),
)

// The register's answer is what is held now; a field typed over stays as typed.
watch(
  () => props.member.contacts,
  (_now, was) => {
    const before = { position: was?.position ?? '', phone: was?.phone ?? '', email: was?.email ?? '' }
    const after = held(props.member)
    for (const f of CONTACT_FIELDS) if (draft[f] === before[f]) draft[f] = after[f]
  },
)

const problems = computed(() =>
  Object.fromEntries(CONTACT_FIELDS.map((f) => [f, contactProblem(f, draft[f])])) as Record<ContactField, '' | 'tooLong' | 'invalid'>,
)
const said = computed(() => (people.said?.place === 'contacts' ? people.said : null))
const refusedFields = computed(() => (said.value?.kind === 'refused' ? (said.value.fields ?? []) : []))

function errorOf(f: ContactField): string {
  const p = problems.value[f]
  if (p === 'tooLong') return t(w('tooLong'), { max: CONTACT_MAX })
  if (p === 'invalid') return t(w(f === 'phone' ? 'phoneInvalid' : 'emailInvalid'))

  return ''
}

const unchanged = computed(() => {
  const now = held(props.member)

  return CONTACT_FIELDS.every((f) => draft[f].trim() === now[f])
})
const wrong = computed(() => CONTACT_FIELDS.some((f) => problems.value[f] !== ''))

async function save() {
  saving.value = true
  await people.setContacts(props.member, { position: draft.position.trim(), phone: draft.phone.trim(), email: draft.email.trim() })
  saving.value = false
}

// A sentence about what was saved a moment ago is worse than none once it is edited.
function edited() {
  if (people.said?.place === 'contacts') people.said = null
}

const marked = (f: ContactField) => refusedFields.value.includes(f)
</script>

<template>
  <div class="border-t border-line px-[18px] py-3" data-block="contacts">
    <p class="mb-2 text-[13px] text-muted-strong">{{ t(w('label')) }}</p>
    <div class="grid gap-3">
      <TextField
        v-model="draft.position"
        :label="t(w('position'))"
        :error="errorOf('position')"
        :invalid="marked('position')"
        autocomplete="off"
        class="max-w-none"
        data-field="contact-position"
        @input="edited"
      />
      <TextField
        v-model="draft.phone"
        :label="t(w('phone'))"
        :error="errorOf('phone')"
        :invalid="marked('phone')"
        autocomplete="off"
        inputmode="tel"
        class="max-w-none"
        data-field="contact-phone"
        @input="edited"
      />
      <TextField
        v-model="draft.email"
        :label="t(w('email'))"
        :error="errorOf('email')"
        :invalid="marked('email')"
        autocomplete="off"
        inputmode="email"
        class="max-w-none"
        data-field="contact-email"
        @input="edited"
      />
    </div>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-2.5">
      <span class="text-[12.5px] text-muted-strong">{{ t(w('hint')) }}</span>
      <Button size="sm" variant="outline" :disabled="unchanged || wrong || saving" data-act="save-contacts" @click="save">{{ t(w('save')) }}</Button>
    </div>
    <SaidLine v-if="said" :said="said" class="mt-2" />
  </div>
</template>
