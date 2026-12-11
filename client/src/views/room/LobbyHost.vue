<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { NAME_MAX } from '../../../../shared/protocol';
import DataSection from '../../components/lobby/DataSection.vue';
import InvitePanel from '../../components/lobby/InvitePanel.vue';
import LobbyPreview from '../../components/lobby/LobbyPreview.vue';
import PlayerList from '../../components/lobby/PlayerList.vue';
import RulesList from '../../components/lobby/RulesList.vue';
import SettingsForm from '../../components/lobby/SettingsForm.vue';
import ThemeGrid from '../../components/lobby/ThemeGrid.vue';
import { LOBBY } from '../../labels';
import { errorText, useRoom } from '../../stores/room';
import { useGeneration } from '../../stores/generation';
import { useSession } from '../../stores/session';
import { useThemes } from '../../stores/themes';

const NAME_DELAY_MS = 500;
const room = useRoom();
const session = useSession();
const themes = useThemes();
const generation = useGeneration();
const message = ref('');
// Kept here while typing: a state from the server would otherwise reset the field.
const hostName = ref(room.view?.hostName ?? session.name);
let nameTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  void themes.load();
  if (room.host) void generation.load(room.host);
});
onBeforeUnmount(() => clearTimeout(nameTimer));

function setHostPlays(event: Event) {
  void room.act('lobby:settings', { hostPlays: (event.target as HTMLInputElement).checked });
}

function sendHostName() {
  session.name = hostName.value;
  clearTimeout(nameTimer);
  nameTimer = setTimeout(
    () => room.act('lobby:settings', { hostName: hostName.value }),
    NAME_DELAY_MS,
  );
}

async function start() {
  message.value = '';
  const result = await room.send('game:start', {});
  if (!result.ok) message.value = errorText(result.error);
}
</script>

<template>
  <div v-if="room.view">
    <LobbyPreview />
    <div class="lobby">
      <div>
        <h2 class="h">
          {{ LOBBY.hostTitle }} <span class="bigcode">{{ room.view.code }}</span>
        </h2>
        <InvitePanel :code="room.view.code" />
        <PlayerList />
        <label class="chk">
          <input type="checkbox" :checked="room.view.hostPlays" @change="setHostPlays" />
          <span>{{ LOBBY.hostPlays }}</span>
        </label>
        <template v-if="room.view.hostPlays">
          <label class="lab" for="host-name">{{ LOBBY.hostName }}</label>
          <div class="field">
            <input
              id="host-name"
              v-model="hostName"
              :maxlength="NAME_MAX"
              autocomplete="nickname"
              :placeholder="LOBBY.hostName"
              @input="sendHostName"
            />
          </div>
        </template>
        <div class="acts">
          <button type="button" class="btn ghost" @click="room.act('room:close', {})">
            {{ LOBBY.closeRoom }}
          </button>
        </div>
        <DataSection />
      </div>
      <div>
        <h3>{{ LOBBY.theme }}</h3>
        <ThemeGrid />
        <SettingsForm />
        <h3>{{ LOBBY.rules }}</h3>
        <RulesList />
        <div class="acts">
          <button type="button" class="btn big" @click="start">{{ LOBBY.start }}</button>
        </div>
        <p class="msg" role="status">{{ message }}</p>
      </div>
    </div>
  </div>
</template>
