<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ordinal } from '../../../../shared/format';
import { categoryColor } from '../../../../shared/palette';
import { MIX_THEME_ID } from '../../../../shared/constants';
import CategoryLegend from '../../components/game/CategoryLegend.vue';
import { usePlayers } from '../../composables/players';
import { PODIUM } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { nameOf, colorOf } = usePlayers();

const ranking = computed(() => room.view?.game?.ranking ?? []);
const shown = computed(() => ranking.value.filter((row) => row.player).length);
const all = computed(() => ranking.value.length > 0 && shown.value >= ranking.value.length);
const categories = computed(() => room.view?.theme?.categories ?? []);

const title = computed(() => {
  if (!all.value) return PODIUM.title;
  const top = ranking.value.filter((row) => row.position === 1 && row.player);
  const names = top.map((row) => nameOf(row.player?.id ?? null));
  return names.length > 1 ? PODIUM.tie(names) : PODIUM.winner(names[0] ?? '');
});
const nextPlace = computed(
  () => ranking.value[ranking.value.length - shown.value - 1]?.position ?? 1,
);

/** The place just revealed comes in with a short animation. */
const popped = ref<number | null>(null);
watch(shown, (now, before) => {
  popped.value = now > before ? ranking.value.length - now : null;
});
</script>

<template>
  <div v-if="room.view" class="narrow">
    <h2 class="h" aria-live="polite">{{ title }}</h2>
    <div class="pod">
      <div
        v-for="(row, index) in ranking"
        :key="index"
        class="rk"
        :class="[
          { shut: !row.player, win: row.player && row.position === 1, pop: index === popped },
          row.player && row.position <= 3 ? `place${row.position}` : '',
        ]"
      >
        <span class="pos">{{ ordinal(row.position) }}</span>
        <span class="who">
          <template v-if="row.player">
            <i class="dot" :style="{ '--p': colorOf(row.player.id) }" />{{ nameOf(row.player.id) }}
          </template>
          <span v-else class="qm" :aria-label="PODIUM.notYet" />
        </span>
        <span class="badges">
          <template v-if="row.player">
            <template v-for="(count, category) in row.player.categories" :key="category">
              <span
                v-if="count"
                class="badge tnum"
                :style="{ '--c': categoryColor(category) }"
                :title="PODIUM.badge(categories[category] ?? '', count)"
              >
                {{ count }}
              </span>
            </template>
          </template>
        </span>
        <span class="sc tnum">{{ row.player ? PODIUM.score(row.player.total) : '…' }}</span>
      </div>
    </div>
    <template v-if="categories.length">
      <p class="hint">{{ PODIUM.badges(room.view.theme?.id === MIX_THEME_ID) }}</p>
      <CategoryLegend :categories="categories" />
    </template>
    <div v-if="room.isHost" class="acts">
      <template v-if="all">
        <button type="button" class="btn big" @click="room.act('room:again', {})">
          {{ PODIUM.again }}
        </button>
        <button type="button" class="btn ghost" @click="room.act('room:close', {})">
          {{ PODIUM.close }}
        </button>
      </template>
      <button v-else type="button" class="btn big" @click="room.act('podium:next', {})">
        {{ PODIUM.revealPlace(nextPlace) }}
      </button>
    </div>
    <p v-else-if="!all" class="hint">{{ PODIUM.waiting }}</p>
  </div>
</template>

<style scoped>
.pod {
  margin: 14px 0 8px;
}

.rk {
  --place: transparent;
  display: grid;
  grid-template-columns: 3.2em minmax(0, 11em) minmax(0, 1fr) auto;
  grid-template-areas: 'pos who badges sc';
  gap: 6px 14px;
  align-items: center;
  padding: 12px 14px;
  border-top: 1px solid var(--line);
  box-shadow: inset 3px 0 0 var(--place);
}

/* Gold, silver and bronze, on the rank and the edge. */
.place1 {
  --place: var(--gold);
}

.place2 {
  --place: var(--silver);
}

.place3 {
  --place: var(--bronze);
}

.pos {
  grid-area: pos;
  font-size: 24px;
  font-weight: 800;
  font-stretch: var(--wide);
  font-variant-numeric: tabular-nums;
}

.place2 .pos,
.place3 .pos {
  color: var(--place);
}

.place1 .pos {
  background: var(--gold-metal);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.who {
  grid-area: who;
  font-size: 18px;
}

.badges {
  grid-area: badges;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.sc {
  grid-area: sc;
  font-size: 20px;
  font-weight: 700;
  white-space: nowrap;
}

.shut {
  color: var(--muted);
}

.shut .pos {
  opacity: 0.5;
}

.win {
  border: 1px solid var(--line-gold);
  border-radius: var(--radius);
  background: linear-gradient(90deg, rgba(212, 175, 55, 0.14), rgba(212, 175, 55, 0.03));
  box-shadow:
    inset 3px 0 0 var(--place),
    var(--relief);
}

.win + .rk {
  border-top-color: transparent;
}

/* Tied winners: one frame each. */
.win + .win {
  margin-top: 8px;
}

.qm {
  display: inline-block;
  width: 7em;
  max-width: 100%;
  height: 12px;
  border-radius: 6px;
  background: var(--line);
}

.badge {
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 26px;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--c);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.pop {
  animation: pop 600ms cubic-bezier(0.2, 0.8, 0.3, 1.2) both;
}

@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.98);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pop {
    animation: none;
  }
}

@media (max-width: 600px) {
  .rk {
    grid-template-columns: 2.6em minmax(0, 1fr) auto;
    grid-template-areas:
      'pos who sc'
      'pos badges badges';
  }
}
</style>
