<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ROOM } from '../labels';
import { useRoom } from '../stores/room';
import { useSession } from '../stores/session';
import { keepAwake } from '../utils/wake-lock';
import AdjustScreen from './room/AdjustScreen.vue';
import ClosedScreen from './room/ClosedScreen.vue';
import LobbyHost from './room/LobbyHost.vue';
import LobbyPlayer from './room/LobbyPlayer.vue';
import PickScreen from './room/PickScreen.vue';
import PodiumScreen from './room/PodiumScreen.vue';
import QuestionScreen from './room/QuestionScreen.vue';
import RevealScreen from './room/RevealScreen.vue';

const props = defineProps<{ code: string }>();
const room = useRoom();
const session = useSession();
const router = useRouter();

const code = computed(() => props.code.toUpperCase());
const view = computed(() => (room.view?.code === code.value ? room.view : null));
/** A new question, or the same one after a reload, starts from a clean answer. */
const questionKey = computed(() => `${view.value?.game?.id}:${view.value?.game?.round}`);

onMounted(async () => {
  if (room.code === code.value) return;
  if (!session.name.trim() && !session.tokenFor(code.value)) {
    await router.replace({ name: 'invite', params: { code: code.value } });
    return;
  }
  keepAwake();
  const result = await room.join(code.value);
  if (!result.ok && result.error !== 'offline') await router.replace({ name: 'home' });
});

// The room is gone after a lost connection: back to the home page, with the reason.
watch(
  () => room.code,
  (value) => {
    if (value === null) void router.replace({ name: 'home' });
  },
);
</script>

<template>
  <p v-if="!view" class="lead" role="status">{{ ROOM.connecting(code) }}</p>
  <template v-else>
    <template v-if="view.phase === 'lobby'">
      <LobbyHost v-if="view.you.role === 'host'" />
      <LobbyPlayer v-else />
    </template>
    <PickScreen v-else-if="view.phase === 'pick'" />
    <QuestionScreen v-else-if="view.phase === 'question'" :key="questionKey" />
    <RevealScreen v-else-if="view.phase === 'reveal'" />
    <AdjustScreen v-else-if="view.phase === 'adjust'" />
    <PodiumScreen v-else-if="view.phase === 'podium'" />
    <ClosedScreen v-else :code="view.code" />
  </template>
</template>
