<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { QUESTION } from '../../labels';

const props = defineProps<{ endsAt: number; limit: number; now: () => number }>();
const emit = defineEmits<{ expire: [] }>();

const LOW_MS = 5000;
const left = ref(Math.max(0, props.endsAt - props.now()));
let expired = false;

const timer = setInterval(() => {
  left.value = Math.max(0, props.endsAt - props.now());
  if (left.value <= 0 && !expired) {
    expired = true;
    emit('expire');
  }
}, 250);
onBeforeUnmount(() => clearInterval(timer));

const width = computed(() => `${Math.min(100, left.value / (props.limit * 10))}%`);
</script>

<template>
  <div class="tim" :class="{ low: left < LOW_MS }">
    <div class="bar"><i :style="{ width }" /></div>
    <span class="tnum">{{ QUESTION.seconds(Math.ceil(left / 1000)) }}</span>
  </div>
</template>

<style scoped>
.tim {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 560px;
  margin: 0 0 10px;
}

.bar {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--line);
  overflow: hidden;
}

i {
  display: block;
  height: 100%;
  background: var(--gold-metal);
  border-radius: 3px;
  transition: width 250ms linear;
}

@media (prefers-reduced-motion: reduce) {
  i {
    transition: none;
  }
}

span {
  min-width: 3.2ch;
  text-align: right;
  white-space: nowrap;
  font-weight: 700;
  color: var(--gold);
}

.low i {
  background: var(--ko);
}

.low span {
  color: var(--ko);
}
</style>
