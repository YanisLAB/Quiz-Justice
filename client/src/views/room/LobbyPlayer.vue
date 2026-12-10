<script setup lang="ts">
import { useRouter } from 'vue-router';
import CategoryLegend from '../../components/game/CategoryLegend.vue';
import LobbyPreview from '../../components/lobby/LobbyPreview.vue';
import PlayerList from '../../components/lobby/PlayerList.vue';
import RulesList from '../../components/lobby/RulesList.vue';
import { LOBBY, THEMES } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const router = useRouter();

async function leave() {
  await room.leave();
  await router.push({ name: 'home' });
}
</script>

<template>
  <div v-if="room.view">
    <LobbyPreview />
    <div class="lobby">
      <div>
        <h2 class="h">
          {{ LOBBY.playerTitle }} <span class="bigcode">{{ room.view.code }}</span>
        </h2>
        <p class="lead">{{ LOBBY.playerLead }}</p>
        <PlayerList />
        <div class="acts">
          <button type="button" class="btn ghost" @click="leave">{{ LOBBY.leave }}</button>
        </div>
      </div>
      <div>
        <h3>{{ LOBBY.theme }}</h3>
        <div v-if="room.view.choice === 'mystery'" class="tcard on">
          <b>{{ THEMES.mystery }}</b>
          <span class="desc">{{ THEMES.mysteryPlayer }}</span>
        </div>
        <div v-else-if="room.view.theme" class="tcard on">
          <b>{{ room.view.theme.name }}</b>
          <span class="desc">{{ room.view.theme.description }}</span>
          <CategoryLegend :categories="room.view.theme.categories" />
        </div>
        <p v-else class="lead">{{ LOBBY.notChosen }}</p>
        <h3>{{ LOBBY.rules }}</h3>
        <RulesList />
      </div>
    </div>
  </div>
</template>
