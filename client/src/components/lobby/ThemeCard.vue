<script setup lang="ts">
import { computed } from 'vue';
import { RESERVE_PER_CATEGORY } from '../../../../shared/constants';
import { categoryColor } from '../../../../shared/palette';
import type { ThemeSummary } from '../../../../shared/types';
import { THEMES } from '../../labels';
import { dateFr } from '../../utils/dates';

const props = defineProps<{ theme: ThemeSummary; selected: boolean }>();
const emit = defineEmits<{ pick: []; manage: [] }>();

const status = computed(() => {
  const { theme } = props;
  if (!theme.ready) return THEMES.preparing(theme.missing);
  return THEMES.fresh(theme.fresh, theme.categories.length * RESERVE_PER_CATEGORY);
});
const generating = computed(() =>
  props.theme.generating > 0 ? THEMES.generating(props.theme.generating) : '',
);
const played = computed(() =>
  props.theme.lastPlayedAt
    ? THEMES.lastPlayed(dateFr(props.theme.lastPlayedAt))
    : THEMES.neverPlayed,
);
</script>

<template>
  <div class="wrap-card">
    <button
      type="button"
      class="tcard"
      :class="{ on: selected, waiting: !theme.ready }"
      :aria-pressed="selected"
      @click="emit('pick')"
    >
      <b>
        {{ theme.name }}<small v-if="!theme.base" class="own">{{ THEMES.own }}</small>
      </b>
      <span class="desc">{{ theme.description }}</span>
      <span class="cats" aria-hidden="true">
        <i
          v-for="(_, index) in theme.categories"
          :key="index"
          :style="{ background: categoryColor(index) }"
        />
      </span>
      <span class="status" :class="{ low: theme.missing > 0 }">{{ status }}</span>
      <span v-if="generating" class="generating">{{ generating }}</span>
      <span v-if="theme.ready" class="played">{{ played }}</span>
    </button>
    <button
      type="button"
      class="manage"
      :aria-label="THEMES.manageLabel(theme.name)"
      @click="emit('manage')"
    >
      {{ THEMES.manage }}
    </button>
  </div>
</template>

<style scoped>
.wrap-card {
  position: relative;
}

.tcard {
  height: 100%;
}

.tcard.waiting {
  background: transparent;
  box-shadow: none;
}

b {
  padding-right: 64px;
}

.own {
  margin-left: 8px;
  padding: 2px 6px;
  border: 1px solid var(--line-gold);
  border-radius: 4px;
  color: var(--gold);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  vertical-align: 3px;
}

.status {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.status.low {
  color: var(--half);
}

.played {
  color: var(--muted);
  font-size: 13px;
}

.generating {
  color: var(--gold);
  font-size: 13px;
  font-weight: 600;
}

.manage {
  position: absolute;
  top: 4px;
  right: 4px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--gold);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-color: var(--line-gold);
  text-underline-offset: 3px;
  cursor: pointer;
}

.manage:hover {
  text-decoration-color: var(--gold);
}
</style>
