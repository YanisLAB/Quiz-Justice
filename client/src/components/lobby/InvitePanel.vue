<script setup lang="ts">
import { computed, ref } from 'vue';
import { LOBBY } from '../../labels';
import { copyText } from '../../utils/copy';

const props = defineProps<{ code: string }>();

const link = computed(() => `${location.origin}/r/${props.code}`);
const label = ref(LOBBY.copyInvite);
const linkText = ref<HTMLElement | null>(null);

function copy() {
  if (copyText(LOBBY.inviteText(link.value, props.code))) {
    label.value = LOBBY.inviteCopied;
    return;
  }
  const selection = getSelection();
  if (linkText.value && selection) selection.selectAllChildren(linkText.value);
  label.value = LOBBY.inviteSelected;
}
</script>

<template>
  <p class="lead">{{ LOBBY.invite }}</p>
  <p class="link">
    <code ref="linkText">{{ link }}</code>
  </p>
  <div class="acts tight">
    <button type="button" class="btn ghost" @click="copy">{{ label }}</button>
  </div>
</template>

<style scoped>
.link {
  margin: 0;
}

code {
  display: block;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg-2);
  color: var(--gold-light);
  font-size: 14px;
  overflow-wrap: anywhere;
}
</style>
