import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { isActive, type GenerationTask } from '../../../shared/generation';
import { api, type HostCredentials } from '../api';
import { socket } from '../socket';
import { useThemes } from './themes';

/** Gemini tasks, followed live: the server sends them to organizers at every step. */
export const useGeneration = defineStore('generation', () => {
  const themes = useThemes();
  const tasks = ref<GenerationTask[]>([]);

  socket.on('generation:progress', (next) => (tasks.value = next));
  socket.on('themes:changed', () => void themes.load());

  /** Gemini can be used: a key on the server, and `HOST_CODE` to protect the quota. */
  const enabled = computed(() => themes.config.gemini && themes.config.hostCodeRequired);

  async function load(host: HostCredentials) {
    tasks.value = await api.tasks(host).catch(() => tasks.value);
  }

  /** A task from an HTTP answer: the live updates may already have brought a newer state. */
  function keep(task: GenerationTask) {
    const known = tasks.value.find((other) => other.id === task.id);
    if (known && known.updatedAt >= task.updatedAt) return known;
    tasks.value = [task, ...tasks.value.filter((other) => other !== known)];
    return task;
  }

  /** The latest task about a theme, or the task with this id. */
  const forTheme = (themeId: string) =>
    tasks.value.find((task) => task.themes.some((theme) => theme.themeId === themeId)) ?? null;
  const byId = (id: string | null) => tasks.value.find((task) => task.id === id) ?? null;

  const busyWith = (task: GenerationTask | null) => Boolean(task && isActive(task));

  return {
    tasks,
    enabled,
    load,
    forTheme,
    byId,
    busyWith,
    start: async (host: HostCredentials, request: Parameters<typeof api.generate>[1]) =>
      keep(await api.generate(host, request)),
    cancel: async (host: HostCredentials, id: string) =>
      keep((await api.cancelTask(host, id)).task),
    retry: async (host: HostCredentials, id: string) => keep((await api.retryTask(host, id)).task),
  };
});
