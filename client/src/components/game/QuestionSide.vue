<script setup lang="ts">
import { computed } from 'vue';
import { categoryColor } from '../../../../shared/palette';
import type { Level } from '../../../../shared/types';
import { HARD_BONUS, LEVELS, stars } from '../../labels';

const props = defineProps<{
  position: number;
  category: number;
  subcategory: string;
  level: Level;
  categories: string[];
}>();

const name = computed(() => props.categories[props.category] ?? '');
</script>

<template>
  <div class="side">
    <div class="big" :style="{ '--c': categoryColor(category) }">
      <span class="n">{{ position + 1 }}</span>
      <span class="st" role="img" :aria-label="LEVELS[level]">{{ stars(level) }}</span>
      <span class="nm">{{ name }}</span>
    </div>
    <p class="meta">
      {{ name }}<template v-if="subcategory">, {{ subcategory }}</template
      ><br />
      {{ LEVELS[level] }}<template v-if="level === 3">{{ HARD_BONUS }}</template>
    </p>
  </div>
</template>

<style scoped>
.side {
  display: grid;
  gap: 10px;
}

.big {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1 / 1.12;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: var(--radius);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(0, 0, 0, 0.12)), var(--c);
  color: #fff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 12px 28px rgba(0, 0, 0, 0.5);
}

.n {
  position: absolute;
  top: 9px;
  left: 11px;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.st {
  font-size: 24px;
  letter-spacing: 2px;
}

.nm {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 10px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
}

@media (max-width: 600px) {
  .side {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .big {
    width: 76px;
    flex: none;
  }

  .st {
    font-size: 16px;
    letter-spacing: 1px;
  }

  .nm,
  .n {
    display: none;
  }
}
</style>
