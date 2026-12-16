<script setup lang="ts">
// AmountInput 的錯誤訊息，格式看不懂時才出現
import { getAmountErrorId, type AmountDrafts } from "../composables/amount-drafts";
import { AMOUNT_ERROR } from "../domain/amount";

defineProps<{ drafts: AmountDrafts; draftKey: string }>();
</script>

<template>
  <p v-if="drafts.isInvalid(draftKey)" :id="getAmountErrorId(draftKey)" class="text-caption text-gap-text"><slot />{{ AMOUNT_ERROR }}</p>
</template>
