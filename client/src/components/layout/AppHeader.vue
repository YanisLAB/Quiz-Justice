<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { usePlayers } from '../../composables/players';
import { APP_TITLE, HEADER, ROOM } from '../../labels';
import { useRoom } from '../../stores/room';
import ProgressStrip from '../game/ProgressStrip.vue';

const room = useRoom();
const route = useRoute();
const { players, colorOf } = usePlayers();

const view = computed(() => room.view);
const game = computed(() => view.value?.game ?? null);
const showPlayers = computed(() => !!view.value && !['lobby', 'closed'].includes(view.value.phase));
const lost = computed(() => !!view.value && !room.connected);

const sub = computed(() => {
  const current = view.value;
  if (!current) {
    const code = route.name === 'room' ? String(route.params.code ?? '') : '';
    return code ? ROOM.connecting(code.toUpperCase()) : HEADER.home;
  }
  const theme = current.theme?.name ?? '';
  const count = game.value?.questionCount ?? 0;
  switch (current.phase) {
    case 'lobby':
      if (current.choice === 'mystery') return HEADER.mysteryLobby;
      return theme || HEADER.waiting;
    case 'pick':
    case 'question':
      return HEADER.round((game.value?.round ?? 0) + 1, count, theme);
    case 'reveal':
      return HEADER.reveal((game.value?.reveal?.index ?? 0) + 1, count, theme);
    case 'adjust':
      return HEADER.adjust;
    case 'podium':
      return HEADER.podium;
    default:
      return HEADER.closed;
  }
});

function statusOf(id: string): string {
  const current = game.value;
  if (view.value?.phase === 'question' && current?.question?.answered.includes(id)) return '✓';
  if (view.value?.phase === 'pick' && current?.picker === id) return HEADER.picking;
  return '';
}
</script>

<template>
  <header class="top">
    <div class="wrap bar">
      <div class="brand">
        <h1>{{ APP_TITLE }}</h1>
        <p class="sub" aria-live="polite">{{ sub }}</p>
      </div>
      <div v-if="view" class="board">
        <span class="chip code"
          >{{ HEADER.room }} <b>{{ view.code }}</b></span
        >
        <template v-if="showPlayers">
          <span
            v-for="player in players"
            :key="player.id"
            class="chip"
            :class="{ me: player.id === view.you.id, off: !player.online }"
            :title="player.online ? undefined : HEADER.offline"
          >
            <i class="dot" :style="{ '--p': colorOf(player.id) }" />{{ player.name }}
            <b
              v-if="statusOf(player.id)"
              class="status"
              :class="{ ok: statusOf(player.id) === '✓' }"
              :aria-label="statusOf(player.id) === '✓' ? HEADER.answered : undefined"
            >
              {{ statusOf(player.id) }}
            </b>
          </span>
        </template>
      </div>
    </div>
    <p v-if="lost" class="wrap net" role="status">{{ HEADER.connectionLost }}</p>
    <div v-if="game && (view?.phase === 'question' || view?.phase === 'reveal')" class="wrap strip">
      <ProgressStrip :cards="game.cards" :current="game.current" />
    </div>
  </header>
</template>

<style scoped>
.top {
  position: relative;
  margin-bottom: clamp(24px, 4vw, 42px);
  background: var(--bg-2);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
}

/* The legacy band, in the dark: its bottom edge in brushed gold. */
.top::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--gold-metal);
}

.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: center;
  justify-content: space-between;
  padding-block: clamp(16px, 2.4vw, 24px);
}

h1 {
  margin: 0;
  font-size: clamp(25px, 3vw, 34px);
  line-height: 1.05;
  background: var(--gold-metal);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.sub {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
}

.board {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 14px;
  font-weight: 500;
}

.chip.code {
  border-color: var(--line-gold);
  color: var(--gold);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.chip.code b {
  font-size: 16px;
  font-weight: 800;
  font-stretch: 125%;
  letter-spacing: 0.08em;
  background: var(--gold-metal);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.chip.me {
  border-color: var(--gold);
}

.chip.off {
  opacity: 0.45;
}

.status {
  font-size: 12px;
  font-weight: 700;
  color: var(--gold);
}

.status.ok {
  color: var(--ok);
}

.net {
  margin-block: 0 14px;
  padding-block: 10px;
  border: 1px solid color-mix(in srgb, var(--ko) 45%, transparent);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--ko) 14%, var(--bg-2));
  color: var(--ink);
  font-weight: 600;
}

.strip {
  padding-bottom: 18px;
}
</style>
