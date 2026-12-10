<script setup lang="ts">
import { usePlayers } from '../../composables/players';
import { ADJUST, REVEAL } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { players, colorOf } = usePlayers();
</script>

<template>
  <div v-if="room.view?.game" class="narrow">
    <h2 class="h">{{ ADJUST.title }}</h2>
    <p class="lead">{{ room.isHost ? ADJUST.hostLead : ADJUST.playerLead }}</p>
    <div>
      <div v-for="player in players" :key="player.id" class="adjrow">
        <span class="who"
          ><i class="dot" :style="{ '--p': colorOf(player.id) }" />{{ player.name }}</span
        >
        <span class="pts">
          <button
            v-if="room.isHost"
            type="button"
            class="pm"
            :aria-label="REVEAL.minus(player.name)"
            @click="room.act('final:points', { player: player.id, step: -1 })"
          >
            −
          </button>
          <b>{{ ADJUST.value(room.view.game.adjustments[player.id] ?? 0) }}</b>
          <button
            v-if="room.isHost"
            type="button"
            class="pm"
            :aria-label="REVEAL.plus(player.name)"
            @click="room.act('final:points', { player: player.id, step: 1 })"
          >
            +
          </button>
        </span>
      </div>
    </div>
    <div v-if="room.isHost" class="acts">
      <button type="button" class="btn big" @click="room.act('podium:next', {})">
        {{ ADJUST.reveal }}
      </button>
      <button type="button" class="btn ghost" @click="room.act('final:back', {})">
        {{ ADJUST.back }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.adjrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
}
</style>
