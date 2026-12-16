<script setup lang="ts">
// ① 通關密碼
import { computed } from "vue";
import { WorkerErrorKind } from "../../api/worker";
import type { PasscodeForm } from "../../composables/passcode-form";
import { OWNER_CONTACT_URL } from "../../constants/content";
import { DEMO_ROUTE, RoutePath } from "../../constants/routes";
import { getInputValue } from "../../utils/dom";
import MfIcon from "../MfIcon.vue";
import PaperTape from "../PaperTape.vue";
import PrimaryButton from "../PrimaryButton.vue";
import { PASSCODE_ERRORS } from "./messages";

const props = defineProps<{ form: PasscodeForm }>();

const error = computed(() => props.form.error && PASSCODE_ERRORS[props.form.error]);
const isWrongPasscode = computed(() => props.form.error === WorkerErrorKind.Unauthorized);
</script>

<template>
  <section>
    <form class="relative mx-auto max-w-md -rotate-[0.5deg] rounded-[20px] bg-surface shadow-card ring-1 ring-line" @submit.prevent="form.submit">
      <PaperTape color="star" />
      <div class="flex h-24 items-center justify-center rounded-t-[20px] bg-cover-50">
        <span class="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="lock" /></span>
      </div>
      <div class="p-6 sm:p-8">
        <h2 class="text-xl font-bold text-ink">輸入通關密碼</h2>
        <p class="mt-2 text-sm text-ink-muted">AI 整理需要花費服務額度，目前只開放版主本人使用。</p>
        <label for="passcode" class="mt-5 block text-sm font-semibold text-ink">通關密碼</label>
        <div class="mt-1.5 flex gap-2">
          <input
            id="passcode"
            :value="form.text"
            :type="form.isVisible ? 'text' : 'password'"
            autocomplete="off"
            :aria-invalid="isWrongPasscode"
            aria-describedby="passcode-message"
            class="w-full rounded-full bg-surface px-4 py-2.5 text-sm outline-none"
            :class="isWrongPasscode ? 'border-2 border-gap ring-2 ring-gap-bg' : 'border border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100'"
            @input="form.setText(getInputValue($event))"
          />
          <button type="button" class="shrink-0 rounded-full border border-line-strong px-4 text-sm text-ink-muted hover:bg-canvas" :aria-pressed="form.isVisible" @click="form.toggleVisible">{{ form.isVisible ? "隱藏" : "顯示" }}</button>
        </div>
        <p v-if="error" id="passcode-message" role="alert" class="mt-2 text-sm font-semibold" :class="[error.toneClass, isWrongPasscode && 'flex items-center gap-1.5']">
          <span v-if="isWrongPasscode" class="flex h-5 w-5 items-center justify-center rounded-full bg-gap text-xs text-white" aria-hidden="true">×</span>{{ error.text }}
        </p>
        <p v-else id="passcode-message" class="mt-2 text-caption text-ink-subtle">只記在這個分頁，關掉就會清除。</p>
        <PrimaryButton type="submit" :disabled="!form.canSubmit" class="mt-6 w-full px-4 py-3 transition duration-200 ease-standard">
          {{ form.isVerifying ? "確認中…" : "確認，下一步" }}
        </PrimaryButton>
        <p class="mt-5 border-t border-dashed border-line-strong pt-4 text-center text-sm text-ink-muted">
          沒有通關密碼？<RouterLink :to="DEMO_ROUTE" class="font-semibold text-module-700 hover:underline">先看看範例</RouterLink>，或
          <RouterLink :to="RoutePath.Collection" class="font-semibold text-module-700 hover:underline">自己輸入金額</RouterLink>
        </p>
        <p class="mt-1 text-center text-sm text-ink-muted">想試用 AI 整理？<a :href="OWNER_CONTACT_URL" target="_blank" rel="noopener noreferrer" class="font-semibold text-module-700 hover:underline">聯絡版主</a></p>
      </div>
    </form>
  </section>
</template>
