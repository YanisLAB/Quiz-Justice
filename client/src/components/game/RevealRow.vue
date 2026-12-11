<script setup lang="ts">
import { computed } from 'vue';
import type { RevealRow } from '../../../../shared/protocol';
import { REVEAL } from '../../labels';

const props = defineProps<{
  row: RevealRow;
  name: string;
  color: string;
  me: boolean;
  host: boolean;
}>();
const emit = defineEmits<{ verdict: []; points: [step: 1 | -1] }>();

const tone = computed(() => ({ 1: 'ok', 0.5: 'half', 0: 'ko' })[props.row.points]);
const verdict = computed(() =>
  props.row.manual ? REVEAL.manual[props.row.points] : props.row.reason,
);
const tags = computed(() =>
  [
    props.row.solo && REVEAL.solo,
    props.row.pile && REVEAL.pile,
    props.row.hard && REVEAL.hard,
    props.row.delta !== 0 && REVEAL.host(props.row.delta),
  ].filter((tag): tag is string => typeof tag === 'string'),
);
</script>

<template>
  <div class="row" :class="{ me }">
    <span class="who"><i class="dot" :style="{ '--p': color }" />{{ name }}</span>
    <span class="said">
      <em v-if="row.answer === null">{{ REVEAL.noAnswer }}</em>
      <em v-else-if="row.answer === ''">{{ REVEAL.passed }}</em>
      <template v-else>{{ row.answer }}</template>
    </span>
    <span class="vd">
      <button
        v-if="host"
        type="button"
        class="verdict"
        :title="REVEAL.changeVerdict"
        :aria-label="REVEAL.verdictOf(verdict, name)"
        @click="emit('verdict')"
      >
        <span class="pill" :class="tone">{{ verdict }}</span>
      </button>
      <span v-else class="pill" :class="tone">{{ verdict }}</span>
      <span v-if="tags.length" class="tags">
        <span v-for="tag in tags" :key="tag" class="tag">{{ tag }}</span>
      </span>
    </span>
    <span class="pts">
      <button
        v-if="host"
        type="button"
        class="pm"
        :aria-label="REVEAL.minus(name)"
        @click="emit('points', -1)"
      >
        −
      </button>
      <b>{{ REVEAL.points(row.total) }}</b>
      <button
        v-if="host"
        type="button"
        class="pm"
        :aria-label="REVEAL.plus(name)"
        @click="emit('points', 1)"
      >
        +
      </button>
    </span>
  </div>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: minmax(0, 9em) minmax(0, 1fr) minmax(0, 1.3fr) auto;
  gap: 6px 14px;
  align-items: center;
  padding: 10px 0;
  border-top: 1px solid var(--line);
}

.me .who {
  text-decoration: underline;
  text-decoration-color: var(--gold);
  text-decoration-thickness: 2px;
  text-underline-offset: 4px;
}

.said {
  overflow-wrap: anywhere;
}

.said em {
  color: var(--muted);
}

.vd {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.pill {
  --t: var(--ko);
  display: inline-block;
  padding: 5px 11px;
  border: 1px solid color-mix(in srgb, var(--t) 40%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--t) 14%, var(--bg-2));
  color: var(--t);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
}

.pill.ok {
  --t: var(--ok);
}

.pill.half {
  --t: var(--half);
}

/* The pill keeps its size; the button around it is a full finger high. */
.verdict {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: none;
  font: inherit;
  cursor: pointer;
}

.verdict:hover .pill {
  border-color: var(--t);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.tag {
  padding: 3px 9px;
  border: 1px solid var(--line-gold);
  border-radius: 999px;
  color: var(--gold);
  font-size: 12.5px;
  font-weight: 600;
}

@media (max-width: 760px) {
  .row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .who,
  .said,
  .vd {
    grid-column: 1;
  }

  .pts {
    grid-column: 2;
    grid-row: 1 / span 3;
  }
}
</style>
