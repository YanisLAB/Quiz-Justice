<script setup lang="ts">
import { onMounted } from 'vue';
import AppHeader from './components/layout/AppHeader.vue';
import { useRoom } from './stores/room';
import { useThemes } from './stores/themes';

const room = useRoom();
const themes = useThemes();

onMounted(() => themes.loadConfig());
</script>

<template>
  <AppHeader />
  <main class="wrap main">
    <RouterView />
  </main>
  <p class="toast" :class="{ show: room.notice }" role="status">{{ room.notice }}</p>
</template>

<style scoped>
.main {
  padding-bottom: clamp(40px, 8vw, 80px);
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 20px;
  z-index: 30;
  max-width: min(92vw, 520px);
  margin: 0;
  padding: 12px 18px;
  border: 1px solid var(--line-gold);
  border-radius: var(--radius);
  background: var(--surface-2);
  color: var(--ink);
  font-weight: 500;
  box-shadow: var(--deep);
  transform: translate(-50%, 0);
  transition: opacity var(--speed);
  opacity: 0;
  pointer-events: none;
}

.toast.show {
  opacity: 1;
}
</style>
