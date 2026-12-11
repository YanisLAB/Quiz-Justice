<script setup lang="ts">
import { QUESTION_COUNTS, TIME_LIMITS, type SettingsPayload } from '../../../../shared/protocol';
import { LOBBY, TIME_LABELS } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();

const change = (settings: SettingsPayload) => room.act('lobby:settings', settings);
const numberOf = (event: Event) => Number((event.target as HTMLSelectElement).value);
</script>

<template>
  <template v-if="room.view">
    <h3>{{ LOBBY.options }}</h3>
    <div class="opts">
      <label>
        {{ LOBBY.questionCount }}
        <select
          :value="room.view.settings.questionCount"
          @change="change({ questionCount: numberOf($event) })"
        >
          <option v-for="count in QUESTION_COUNTS" :key="count" :value="count">{{ count }}</option>
        </select>
      </label>
      <label>
        {{ LOBBY.timeLimit }}
        <select
          :value="room.view.settings.timeLimit"
          @change="change({ timeLimit: numberOf($event) })"
        >
          <option v-for="limit in TIME_LIMITS" :key="limit" :value="limit">
            {{ TIME_LABELS[limit] }}
          </option>
        </select>
      </label>
    </div>
    <label class="chk">
      <input
        type="checkbox"
        :checked="room.view.settings.hiddenColors"
        @change="change({ hiddenColors: ($event.target as HTMLInputElement).checked })"
      />
      <span>
        {{ LOBBY.hiddenColors }}<small>{{ LOBBY.hiddenColorsHint }}</small>
      </span>
    </label>
  </template>
</template>

<style scoped>
.opts {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  margin-bottom: 6px;
}

.opts label {
  display: grid;
  gap: 6px;
  color: var(--gold);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.opts select {
  letter-spacing: normal;
  text-transform: none;
}
</style>
