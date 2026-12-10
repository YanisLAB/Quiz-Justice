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
  border-bottom: 1px solid var(--line);
  margin-bottom: clamp(22px, 4vw, 40px);
}

.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  align-items: center;
  justify-content: space-between;
  padding-block: 14px;
}

h1 {
  margin: 0;
  font-size: clamp(22px, 2.6vw, 27px);
  line-height: 1.1;
}

.sub {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 14px;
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
  padding: 4px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 14px;
  font-weight: 500;
}

.chip.code {
  border-color: color-mix(in srgb, var(--gold) 55%, transparent);
  color: var(--muted);
}

.chip.code b {
  color: var(--gold-ink);
  font-family: var(--serif);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.chip.me {
  border-color: var(--accent);
}

.chip.off {
  opacity: 0.5;
}

.status {
  font-size: 12px;
  font-weight: 600;
  color: var(--gold-ink);
}

.status.ok {
  color: var(--ok);
}

.net {
  margin-block: 0 12px;
  padding-block: 10px;
  border-radius: var(--radius);
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.strip {
  padding-bottom: 14px;
}
</style>
