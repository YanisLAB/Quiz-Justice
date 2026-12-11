<script setup lang="ts">
import { LOBBY } from '../../labels';
import { usePlayers } from '../../composables/players';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { players, colorOf } = usePlayers();
</script>

<template>
  <h3>
    {{ LOBBY.players }} <span class="count tnum">({{ players.length }})</span>
  </h3>
  <div class="plist" aria-live="polite">
    <span v-for="player in players" :key="player.id" class="pl" :class="{ off: !player.online }">
      <i class="dot" :style="{ '--p': colorOf(player.id) }" />{{ player.name
      }}<template v-if="player.id === room.view?.you.id">{{ LOBBY.you }}</template>
    </span>
    <span v-if="!players.length" class="hint">{{ LOBBY.nobody }}</span>
  </div>
</template>

<style scoped>
.count {
  color: var(--muted);
  letter-spacing: 0.04em;
}

.plist {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.pl {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-weight: 500;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.pl.off {
  opacity: 0.5;
}
</style>
