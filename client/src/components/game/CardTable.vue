<script setup lang="ts">
import { categoryColor } from '../../../../shared/palette';
import { PICK } from '../../labels';

export interface TableCard {
  /** Null for a face-down card without color. */
  category: number | null;
  done: boolean;
}

defineProps<{ cards: TableCard[]; kind: 'mini' | 'pick'; canPick?: boolean }>();
const emit = defineEmits<{ pick: [position: number] }>();

const color = (card: TableCard) =>
  card.category === null ? undefined : categoryColor(card.category);
</script>

<template>
  <div class="table" :class="kind" :aria-hidden="kind === 'mini' || undefined">
    <template v-for="(card, position) in cards" :key="position">
      <button
        v-if="canPick && !card.done"
        type="button"
        class="el"
        :class="{ hid: card.category === null }"
        :style="{ '--c': color(card) }"
        :aria-label="PICK.card(position + 1)"
        @click="emit('pick', position)"
      >
        <span class="n">{{ position + 1 }}</span><span class="s">?</span>
      </button>
      <div
        v-else
        class="el"
        :class="{ done: card.done, hid: card.category === null }"
        :style="{ '--c': color(card) }"
      >
        <span class="n">{{ position + 1 }}</span><span class="s">{{ card.done ? '✓' : '?' }}</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.table {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 6px;
}

.el {
  --c: var(--muted);
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 6 / 5;
  padding: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
  border-left: 4px solid var(--c);
  border-radius: 6px;
  background: color-mix(in srgb, var(--c) 7%, var(--surface));
  color: var(--c);
  font: inherit;
  font-family: var(--serif);
  line-height: 1;
  transition:
    transform var(--speed),
    box-shadow var(--speed);
}

.el .n {
  position: absolute;
  top: 5px;
  left: 7px;
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 600;
  opacity: 0.75;
}

.el .s {
  font-size: clamp(16px, 2.2vw, 26px);
  white-space: nowrap;
}

.el.done {
  background: var(--c);
  border-color: var(--c);
  color: #fff;
}

.el.hid {
  --c: var(--muted);
  border: 1px dashed color-mix(in srgb, var(--ink) 30%, transparent);
  background: var(--surface);
}

button.el {
  cursor: pointer;
}

button.el:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgb(27 30 36 / 12%);
}

.mini {
  gap: 4px;
}

.mini .el {
  aspect-ratio: 3 / 1;
  border-left-width: 3px;
  border-radius: 4px;
}

.mini .el .n {
  top: 2px;
  left: 5px;
  font-size: 9px;
}

.mini .el .s {
  font-size: clamp(11px, 1.3vw, 15px);
}

@media (max-width: 600px) {
  .table {
    gap: 3px;
  }

  .mini .el {
    aspect-ratio: 1;
  }

  .mini .el .n {
    display: none;
  }

  .pick {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
  }

  .pick .el {
    aspect-ratio: 5 / 4;
  }

  .pick .el .s {
    font-size: 20px;
  }
}
</style>
