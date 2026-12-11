<script setup lang="ts">
import { categoryColor } from '../../../../shared/palette';
import { PICK } from '../../labels';

export interface TableCard {
  /** Null for a face-down card without color. */
  category: number | null;
  done: boolean;
}

defineProps<{
  cards: TableCard[];
  kind: 'mini' | 'pick';
  canPick?: boolean;
  /** Category names, written at the bottom of each card like an element's name. */
  names?: string[];
}>();
const emit = defineEmits<{ pick: [position: number] }>();

const color = (card: TableCard) =>
  card.category === null ? undefined : categoryColor(card.category);
</script>

<template>
  <div class="table" :class="kind" :aria-hidden="kind === 'mini' || undefined">
    <component
      :is="canPick && !card.done ? 'button' : 'div'"
      v-for="(card, position) in cards"
      :key="position"
      :type="canPick && !card.done ? 'button' : undefined"
      class="el"
      :class="{ done: card.done, hid: card.category === null }"
      :style="{ '--c': color(card) }"
      :aria-label="canPick && !card.done ? PICK.card(position + 1) : undefined"
      @click="canPick && !card.done && emit('pick', position)"
    >
      <span class="n tnum">{{ position + 1 }}</span>
      <span class="s">{{ card.done ? '✓' : '?' }}</span>
      <span v-if="names && card.category !== null" class="nm">{{ names[card.category] }}</span>
    </component>
  </div>
</template>

<style scoped>
.table {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 7px;
}

.el {
  --c: transparent;
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 6 / 5;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  line-height: 1;
  box-shadow:
    inset 0 4px 0 var(--c),
    inset 0 5px 0 rgba(255, 255, 255, 0.05),
    0 4px 12px rgba(0, 0, 0, 0.3);
  transition:
    transform var(--speed),
    border-color var(--speed),
    box-shadow var(--speed);
}

.el .n {
  position: absolute;
  top: 9px;
  left: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--gold);
}

.el .s {
  font-size: clamp(16px, 2.3vw, 27px);
  font-weight: 800;
  font-stretch: var(--wide);
  white-space: nowrap;
  opacity: 0.9;
}

.el .nm {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 6px;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.el.hid {
  --c: transparent;
}

.el.done {
  opacity: 0.35;
}

button.el {
  cursor: pointer;
}

button.el:hover {
  transform: translateY(-3px);
  border-color: var(--gold);
  box-shadow:
    inset 0 4px 0 var(--c),
    var(--halo),
    0 10px 22px rgba(0, 0, 0, 0.45);
}

.mini {
  gap: 4px;
}

.mini .el {
  aspect-ratio: 2 / 1;
  border-radius: 5px;
  box-shadow:
    inset 0 3px 0 var(--c),
    0 2px 6px rgba(0, 0, 0, 0.3);
}

.mini .el .n {
  top: 7px;
  left: 6px;
  font-size: 10px;
}

.mini .el .s {
  font-size: clamp(12px, 1.6vw, 19px);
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

  .pick .el .nm {
    display: none;
  }
}
</style>
