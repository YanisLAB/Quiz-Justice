import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { PublicConfig, ThemeSummary } from '../../../shared/types';
import { api } from '../api';

export const useThemes = defineStore('themes', () => {
  const config = ref<PublicConfig>({ gemini: false, hostCodeRequired: false });
  const list = ref<ThemeSummary[]>([]);

  async function loadConfig() {
    config.value = await api.config().catch(() => config.value);
  }

  async function load() {
    list.value = await api.themes().catch(() => list.value);
  }

  return { config, list, loadConfig, load };
});
