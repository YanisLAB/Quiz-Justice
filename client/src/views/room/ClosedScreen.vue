<script setup lang="ts">
import { useRouter } from 'vue-router';
import { CLOSED } from '../../labels';
import { useRoom } from '../../stores/room';

const props = defineProps<{ code: string }>();
const room = useRoom();
const router = useRouter();

async function home() {
  await room.leave();
  await router.push({ name: 'home' });
}
</script>

<template>
  <div class="panel narrow">
    <h2 class="h">{{ CLOSED.title(props.code) }}</h2>
    <p class="lead">{{ CLOSED.lead }}</p>
    <div class="acts">
      <button type="button" class="btn" @click="home">{{ CLOSED.home }}</button>
    </div>
  </div>
</template>
