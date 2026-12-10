<script setup lang="ts">
import { GEMINI } from '../../labels';
import { useThemes } from '../../stores/themes';

defineProps<{ busy?: boolean }>();
const emit = defineEmits<{ generate: [] }>();
const themes = useThemes();
</script>

<template>
  <details v-if="themes.config.gemini">
    <summary>{{ GEMINI.summary }}</summary>
    <div class="acts tight">
      <button
        type="button"
        class="btn"
        :disabled="busy || !themes.config.hostCodeRequired"
        @click="emit('generate')"
      >
        {{ GEMINI.generate }}
      </button>
    </div>
    <p class="hint">
      {{ themes.config.hostCodeRequired ? GEMINI.help : GEMINI.hostCodeUnset }}
    </p>
  </details>
</template>
