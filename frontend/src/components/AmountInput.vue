<script setup lang="ts">
// 金額輸入框：輸入中保留原文字；格式看不懂時送出輸入前的金額，錯誤訊息用 AmountError 顯示
import { getAmountErrorId, type AmountDrafts } from "../composables/amount-drafts";
import { getInputValue } from "../utils/dom";

const props = defineProps<{ amount: number; drafts: AmountDrafts; draftKey: string }>();
const emit = defineEmits<{
  /** 輸入中，每次打字都送出 */
  update: [amount: number];
  /** 離開欄位，而且格式正確 */
  commit: [];
}>();

function onInput(event: Event) {
  emit("update", props.drafts.update(props.draftKey, getInputValue(event), props.amount));
}
function onChange() {
  if (props.drafts.commit(props.draftKey)) emit("commit");
}
</script>

<template>
  <input
    type="text"
    inputmode="decimal"
    :value="drafts.getText(draftKey, amount)"
    :aria-invalid="drafts.isInvalid(draftKey)"
    :aria-describedby="drafts.isInvalid(draftKey) ? getAmountErrorId(draftKey) : undefined"
    class="tabular-nums outline-none"
    @input="onInput"
    @change="onChange"
  />
</template>
