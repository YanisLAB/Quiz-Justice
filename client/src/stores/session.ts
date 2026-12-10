import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { NAME_MAX, PID_PATTERN } from '../../../shared/protocol';
import { newPid } from '../utils/pid';
import { readStored, writeStored } from '../utils/storage';

const KEYS = {
  pid: 'quiz.pid',
  name: 'quiz.name',
  hostTokens: 'quiz.hostTokens',
  hostCode: 'quiz.hostCode',
};

/** Who this browser is: kept across reloads, so that a player or the host comes back as is. */
export const useSession = defineStore('session', () => {
  const stored = readStored(KEYS.pid, '');
  const pid = PID_PATTERN.test(stored) ? stored : newPid();
  writeStored(KEYS.pid, pid);

  const name = ref(readStored(KEYS.name, '').slice(0, NAME_MAX));
  const hostTokens = ref(readStored<Record<string, string>>(KEYS.hostTokens, {}));
  const hostCode = ref(readStored(KEYS.hostCode, ''));

  watch(name, (value) => writeStored(KEYS.name, value));
  watch(hostCode, (value) => writeStored(KEYS.hostCode, value));
  watch(hostTokens, (value) => writeStored(KEYS.hostTokens, value), { deep: true });

  const tokenFor = (code: string): string | undefined => hostTokens.value[code];

  function saveHostToken(code: string, token: string) {
    hostTokens.value = { ...hostTokens.value, [code]: token };
  }

  function forgetRoom(code: string) {
    hostTokens.value = Object.fromEntries(
      Object.entries(hostTokens.value).filter(([key]) => key !== code),
    );
  }

  return { pid, name, hostCode, tokenFor, saveHostToken, forgetRoom };
});
