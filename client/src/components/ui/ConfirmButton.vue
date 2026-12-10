<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';

/** A button pressed twice within 5 seconds, for what should not happen by mistake. */
defineProps<{ label: string; confirmLabel: string }>();
const emit = defineEmits<{ confirm: [] }>();

const ARMED_MS = 5000;
const armed = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function press() {
  if (armed.value) {
    armed.value = false;
    clearTimeout(timer);
    emit('confirm');
    return;
  }
  armed.value = true;
  timer = setTimeout(() => (armed.value = false), ARMED_MS);
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <button type="button" class="btn ghost" :class="{ danger: armed }" @click="press">
    {{ armed ? confirmLabel : label }}
  </button>
</template>
