<script setup lang="ts">
// The way to the page of an assistant's tools: a circled i, so it reads as
// something that informs, beside its words.
import { RouterLink } from 'vue-router'
import { buttonVariants, cn } from 'uibyte'

import { PEOPLE_ASSISTANT_TOOLS } from '../../routes'

defineProps<{ label: string; button?: boolean }>()
</script>

<template>
  <RouterLink
    :to="{ name: PEOPLE_ASSISTANT_TOOLS }"
    :class="
      button
        ? cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5')
        : 'inline-flex items-center gap-1.5 rounded-chip text-[12.5px] text-status-ontrack-fg underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus'
    "
    data-act="assistant-tools"
  >
    <span
      class="inline-flex size-[16px] shrink-0 items-center justify-center rounded-full border border-current font-mono text-[10px] font-bold leading-none"
      aria-hidden="true"
      >i</span
    >
    {{ label }}
  </RouterLink>
</template>
