<script setup lang="ts">
import { computed, ref } from 'vue';
import CardTable from '../../components/game/CardTable.vue';
import CategoryLegend from '../../components/game/CategoryLegend.vue';
import ConfirmButton from '../../components/ui/ConfirmButton.vue';
import { usePlayers } from '../../composables/players';
import { PICK, QUESTION } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { nameOf, colorOf } = usePlayers();
const sentRound = ref<number | null>(null);

const game = computed(() => room.view?.game ?? null);
const mine = computed(() => !!game.value?.picker && game.value.picker === room.view?.you.id);
const pickerName = computed(() => nameOf(game.value?.picker ?? null));

async function pick(position?: number) {
  const current = game.value;
  if (!current) return;
  sentRound.value = current.round;
  const result = await room.act('game:pick', {
    gameId: current.id,
    round: current.round,
    position,
  });
  if (!result.ok) sentRound.value = null;
}
</script>

<template>
  <div v-if="game && room.view">
    <p v-if="game.mystery && game.round === 0 && room.view.theme" class="reveal">
      {{ PICK.mysteryWas }} <b>{{ room.view.theme.name }}</b> !
    </p>
    <div class="pickbar">
      <p class="prompt" aria-live="polite">
        <i class="dot" :style="{ '--p': colorOf(game.picker) }" />
        {{ mine ? PICK.yourTurn : PICK.turnOf(pickerName) }}
      </p>
      <div class="acts">
        <button v-if="mine || room.isHost" type="button" class="btn" @click="pick()">
          {{ mine ? PICK.random : PICK.randomFor(pickerName) }}
        </button>
        <ConfirmButton
          v-if="room.isHost"
          :label="QUESTION.end"
          :confirm-label="QUESTION.confirmEnd"
          @confirm="room.act('game:end', {})"
        />
      </div>
    </div>
    <p v-if="room.isHost && !mine" class="hint2">{{ PICK.hostMay }}</p>
    <p v-if="sentRound === game.round" class="hint2">{{ PICK.sent }}</p>
    <CardTable
      class="grid"
      :cards="game.cards"
      kind="pick"
      :names="room.view.theme?.categories"
      :can-pick="mine || room.isHost"
      @pick="pick"
    />
    <CategoryLegend v-if="room.view.theme" :categories="room.view.theme.categories" />
  </div>
</template>

<style scoped>
.reveal {
  margin: 0 0 20px;
  font-size: clamp(22px, 3vw, 30px);
  font-weight: 700;
  font-stretch: var(--wide);
  line-height: 1.2;
}

.reveal b {
  font-weight: 800;
  background: var(--gold-metal);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.pickbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  align-items: center;
  justify-content: space-between;
}

.pickbar .acts {
  margin-top: 0;
}

.prompt {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: clamp(21px, 2.6vw, 27px);
  font-weight: 800;
  font-stretch: var(--wide);
  line-height: 1.2;
}

.prompt .dot {
  width: 14px;
  height: 14px;
}

.grid {
  margin-top: 22px;
}
</style>
