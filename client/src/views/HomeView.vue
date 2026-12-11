<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { NAME_MAX, ROOM_CODE_PATTERN } from '../../../shared/protocol';
import CardTable from '../components/game/CardTable.vue';
import HostCodeModal from '../components/modals/HostCodeModal.vue';
import { ERRORS, HOME } from '../labels';
import { errorText, useRoom } from '../stores/room';
import { useSession } from '../stores/session';
import { useThemes } from '../stores/themes';
import { previewCategories } from '../utils/preview';
import { keepAwake } from '../utils/wake-lock';

const props = defineProps<{ code?: string }>();
const room = useRoom();
const session = useSession();
const themes = useThemes();
const router = useRouter();

const PREVIEW = previewCategories(50, 5, 'accueil').map((category) => ({ category, done: false }));
const roomCode = ref((props.code ?? '').toUpperCase().slice(0, 4));
const message = ref('');
const askHostCode = ref(false);
const hostCodeError = ref('');
const nameInput = ref<HTMLInputElement | null>(null);
const codeInput = ref<HTMLInputElement | null>(null);

onMounted(() => {
  message.value = room.homeMessage;
  room.homeMessage = '';
});

function onCode(event: Event) {
  const input = event.target as HTMLInputElement;
  roomCode.value = input.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  input.value = roomCode.value;
}

function hasName(): boolean {
  session.name = session.name.slice(0, NAME_MAX);
  if (session.name.trim()) return true;
  message.value = HOME.noName;
  nameInput.value?.focus();
  return false;
}

async function join() {
  if (!ROOM_CODE_PATTERN.test(roomCode.value)) {
    message.value = HOME.badCode;
    codeInput.value?.focus();
    return;
  }
  if (!hasName()) return;
  keepAwake();
  message.value = HOME.joining(roomCode.value);
  const result = await room.join(roomCode.value);
  room.homeMessage = '';
  if (result.ok) await router.push({ name: 'room', params: { code: roomCode.value } });
  else message.value = errorText(result.error);
}

async function create() {
  if (!hasName()) return;
  if (themes.config.hostCodeRequired && !session.hostCode) {
    askHostCode.value = true;
    return;
  }
  keepAwake();
  message.value = HOME.creating;
  const result = await room.create();
  if (result.ok) {
    await router.push({ name: 'room', params: { code: result.code } });
    return;
  }
  message.value = errorText(result.error);
  if (result.error === 'host_code') {
    session.hostCode = '';
    hostCodeError.value = ERRORS.host_code;
    askHostCode.value = true;
  }
}

function useHostCode(value: string) {
  session.hostCode = value;
  askHostCode.value = false;
  hostCodeError.value = '';
  void create();
}

function enterFromName() {
  if (roomCode.value) void join();
}
</script>

<template>
  <CardTable class="preview" :cards="PREVIEW" kind="mini" />
  <div class="home">
    <div class="name">
      <label class="lab" for="name">{{ HOME.nameLabel }}</label>
      <div class="field">
        <input
          id="name"
          ref="nameInput"
          v-model="session.name"
          :maxlength="NAME_MAX"
          autocomplete="nickname"
          :placeholder="HOME.nameLabel"
          @keydown.enter.prevent="enterFromName"
        />
      </div>
    </div>
    <section class="panel">
      <h2 class="h">{{ HOME.joinTitle }}</h2>
      <p class="lead">{{ HOME.joinLead }}</p>
      <label class="lab" for="code">{{ HOME.codeLabel }}</label>
      <div class="field code">
        <input
          id="code"
          ref="codeInput"
          :value="roomCode"
          maxlength="4"
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
          placeholder="ABCD"
          @input="onCode"
          @keydown.enter.prevent="join"
        />
      </div>
      <div class="acts">
        <button type="button" class="btn" @click="join">{{ HOME.join }}</button>
      </div>
    </section>
    <section class="panel">
      <h2 class="h">{{ HOME.createTitle }}</h2>
      <p class="lead">{{ HOME.createLead }}</p>
      <div class="acts">
        <button type="button" class="btn" @click="create">{{ HOME.create }}</button>
      </div>
    </section>
    <p class="msg wide" role="status">{{ message }}</p>
  </div>
  <HostCodeModal
    v-if="askHostCode"
    :error="hostCodeError"
    @close="askHostCode = false"
    @confirm="useHostCode"
  />
</template>

<style scoped>
.preview {
  margin-bottom: clamp(22px, 4vw, 40px);
}

.home {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px clamp(16px, 3vw, 28px);
}

.name,
.wide {
  grid-column: 1 / -1;
}

.name {
  max-width: 420px;
}

.code input {
  color: var(--gold-light);
  font-size: 28px;
  font-weight: 800;
  font-stretch: 125%;
  letter-spacing: 0.3em;
  text-transform: uppercase;
}

.panel .h {
  font-size: clamp(23px, 2.6vw, 28px);
}

@media (max-width: 760px) {
  .home {
    grid-template-columns: 1fr;
  }
}
</style>
