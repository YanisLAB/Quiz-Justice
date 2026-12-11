<script setup lang="ts">
import { computed } from 'vue';
import QuestionSide from '../../components/game/QuestionSide.vue';
import RevealRow from '../../components/game/RevealRow.vue';
import ConfirmButton from '../../components/ui/ConfirmButton.vue';
import { usePlayers } from '../../composables/players';
import { QUESTION, REVEAL } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { nameOf, colorOf } = usePlayers();

const view = computed(() => room.view);
const reveal = computed(() => view.value?.game?.reveal ?? null);
const right = computed(() => reveal.value?.rows.filter((row) => row.points === 1).length ?? 0);
const next = computed(() => {
  const current = reveal.value;
  if (!current) return '';
  if (!current.latest) return REVEAL.backTo(current.index + 2);
  return current.more ? REVEAL.next : REVEAL.toAdjust;
});
</script>

<template>
  <div v-if="view && reveal" class="qcard">
    <QuestionSide
      :position="reveal.position"
      :category="reveal.category"
      :subcategory="reveal.subcategory"
      :level="reveal.level"
      :categories="view.theme?.categories ?? []"
    />
    <div>
      <p v-if="!reveal.latest" class="hint2">{{ REVEAL.reviewing(reveal.index + 1) }}</p>
      <h2 class="q sm">{{ reveal.text }}</h2>
      <p class="answer">{{ reveal.correct }}</p>
      <p v-if="reveal.explanation" class="ex">{{ reveal.explanation }}</p>
      <p v-if="reveal.tolerance" class="tol">{{ reveal.tolerance }}</p>
      <div class="res">
        <p v-if="reveal.rows.length" class="qsum">
          {{ REVEAL.summary(right, reveal.rows.length) }}
        </p>
        <p v-if="room.isHost" class="hint">{{ REVEAL.hostHint }}</p>
        <RevealRow
          v-for="row in reveal.rows"
          :key="row.id"
          :row="row"
          :name="nameOf(row.id)"
          :color="colorOf(row.id)"
          :me="row.id === view.you.id"
          :host="room.isHost"
          @verdict="room.act('review:verdict', { player: row.id })"
          @points="(step) => room.act('review:points', { player: row.id, step })"
        />
      </div>
      <div v-if="room.isHost" class="acts">
        <button
          type="button"
          class="btn"
          :class="{ big: reveal.latest }"
          @click="room.act('review:nav', { step: 1 })"
        >
          {{ next }}
        </button>
        <button
          v-if="reveal.index > 0"
          type="button"
          class="btn ghost"
          @click="room.act('review:nav', { step: -1 })"
        >
          {{ REVEAL.previous }}
        </button>
        <ConfirmButton
          v-if="reveal.more"
          :label="QUESTION.end"
          :confirm-label="QUESTION.confirmEnd"
          @confirm="room.act('game:end', {})"
        />
      </div>
      <p v-else class="hint">{{ reveal.latest ? REVEAL.hostNext : REVEAL.hostBack }}</p>
    </div>
  </div>
</template>

<style scoped>
.answer {
  margin: 0 0 10px;
  font-size: clamp(28px, 4vw, 42px);
  font-weight: 800;
  font-stretch: var(--wide);
  line-height: 1.08;
  color: var(--gold-light);
}

.ex {
  max-width: 62ch;
  margin: 0 0 8px;
  font-size: 17px;
}

.tol {
  max-width: 62ch;
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.res {
  margin-top: 22px;
}

.qsum {
  margin: 0 0 4px;
  font-size: 17px;
  font-weight: 700;
}
</style>
