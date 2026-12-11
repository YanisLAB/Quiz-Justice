<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { MODAL } from '../../labels';

defineProps<{ title: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();

const titleId = useId();
const dialog = ref<HTMLElement | null>(null);
const opener = document.activeElement as HTMLElement | null;

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary';

/** Tab and Shift+Tab go round the window, never to the page behind it. */
function keepFocusInside(event: KeyboardEvent) {
  const box = dialog.value;
  if (!box) return;
  // checkVisibility also hides what a closed <details> holds; older browsers only have the boxes.
  const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (item) => item.checkVisibility?.() ?? item.getClientRects().length > 0,
  );
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const outside = !box.contains(active);
  if (!first || !last) return;
  if (event.shiftKey && (active === first || outside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || outside)) {
    event.preventDefault();
    first.focus();
  }
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
  else if (event.key === 'Tab') keepFocusInside(event);
}

onMounted(async () => {
  document.addEventListener('keydown', onKey);
  await nextTick();
  const field = dialog.value?.querySelector<HTMLElement>('input, textarea, .btn');
  (field ?? dialog.value)?.focus({ preventScroll: true });
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey);
  opener?.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')">
      <div
        ref="dialog"
        class="dialog"
        :class="{ wide }"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
      >
        <button type="button" class="close" :aria-label="MODAL.close" @click="emit('close')">
          ×
        </button>
        <h2 :id="titleId">{{ title }}</h2>
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.72);
  animation: fade var(--speed) ease-out;
}

.dialog {
  position: relative;
  width: 100%;
  max-width: 540px;
  max-height: calc(100svh - 32px);
  overflow: auto;
  padding: clamp(20px, 4vw, 30px);
  border: 1px solid var(--line-gold);
  border-radius: calc(var(--radius) + 4px);
  background: var(--surface-2);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.06),
    var(--deep);
  outline: 0;
}

.dialog.wide {
  max-width: 660px;
}

h2 {
  font-size: clamp(22px, 3vw, 27px);
  line-height: 1.15;
  margin: 0 48px 12px 0;
}

.close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 44px;
  height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg-2);
  color: var(--ink);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.close:hover {
  border-color: var(--line-gold);
  color: var(--gold);
}

@keyframes fade {
  from {
    opacity: 0;
  }
}
</style>
