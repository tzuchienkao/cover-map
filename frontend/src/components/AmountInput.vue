<script setup lang="ts">
// 金額輸入框：輸入中保留原文字，格式正確才送出金額；錯誤訊息用 AmountError 顯示
import { getAmountErrorId, type AmountDrafts } from "../composables/amount-drafts";
import { getInputValue } from "../utils/dom";

const props = defineProps<{ amount: number; drafts: AmountDrafts; draftKey: string }>();
const emit = defineEmits<{
  /** 輸入中，每次解析成功就送出 */
  update: [amount: number];
  /** 離開欄位，而且格式正確 */
  commit: [];
}>();

function onInput(event: Event) {
  const amount = props.drafts.update(props.draftKey, getInputValue(event));
  if (amount !== null) emit("update", amount);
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
