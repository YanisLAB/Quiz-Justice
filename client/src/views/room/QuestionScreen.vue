<script setup lang="ts">
import { computed, ref } from 'vue';
import { ANSWER_MAX } from '../../../../shared/protocol';
import AnswerInput from '../../components/game/AnswerInput.vue';
import CountdownBar from '../../components/game/CountdownBar.vue';
import QuestionSide from '../../components/game/QuestionSide.vue';
import ConfirmButton from '../../components/ui/ConfirmButton.vue';
import { usePlayers } from '../../composables/players';
import { QUESTION } from '../../labels';
import { useRoom } from '../../stores/room';

const room = useRoom();
const { players } = usePlayers();
const selected = ref<number | null>(null);
const draft = ref('');
const message = ref('');
const sending = ref(false);

const view = computed(() => room.view);
const game = computed(() => view.value?.game ?? null);
const question = computed(() => game.value?.question ?? null);
const playing = computed(() => !!view.value?.you.playing);
const received = computed(() => !!question.value?.answered.includes(view.value?.you.id ?? ''));
const sent = computed(() => sending.value || received.value);

const status = computed(() => {
  const answered = new Set(question.value?.answered);
  const got = players.value.filter((player) => answered.has(player.id)).length;
  const text = QUESTION.status(got, players.value.length);
  if (!room.isHost || got === players.value.length) return text;
  const waiting = players.value
    .filter((player) => !answered.has(player.id))
    .map((player) => player.name + (player.online ? '' : QUESTION.offline));
  return text + QUESTION.waitingFor(waiting);
});

/** At the end of the time, what is selected or typed is sent, or an empty answer. */
async function submit(skip = false, auto = false) {
  const current = game.value;
  if (!current || !question.value || !playing.value || sent.value) return;
  let answer = '';
  if (!skip || auto) {
    answer =
      question.value.type === 'qcm'
        ? selected.value === null
          ? ''
          : String(selected.value)
        : draft.value.trim().slice(0, ANSWER_MAX);
  }
  if (!skip && !auto && !answer) {
    message.value = question.value.type === 'qcm' ? QUESTION.chooseFirst : QUESTION.writeFirst;
    return;
  }
  sending.value = true;
  const result = await room.act('game:answer', {
    gameId: current.id,
    round: current.round,
    answer,
  });
  if (!result.ok) sending.value = false;
}
</script>

<template>
  <div v-if="view && game && question" class="qcard">
    <QuestionSide
      :position="question.position"
      :category="question.category"
      :subcategory="question.subcategory"
      :level="question.level"
      :categories="view.theme?.categories ?? []"
    />
    <div>
      <CountdownBar
        v-if="question.endsAt !== null && view.settings.timeLimit"
        :ends-at="question.endsAt"
        :limit="view.settings.timeLimit"
        :now="room.serverNow"
        @expire="submit(true, true)"
      />
      <h2 class="q">{{ question.text }}</h2>
      <p v-if="!playing" class="lead">
        {{ room.isHost ? QUESTION.hostWatching : QUESTION.spectator }}
      </p>
      <div v-else-if="sent" class="sentbox" role="status">
        <p class="big">{{ QUESTION.sent }}</p>
        <p class="hint">{{ received ? QUESTION.received : QUESTION.sending }}</p>
      </div>
      <template v-else>
        <AnswerInput
          v-model:selected="selected"
          v-model:draft="draft"
          :question="question"
          @submit="submit()"
          @update:selected="message = ''"
          @update:draft="message = ''"
        />
        <p class="msg" role="status">{{ message }}</p>
        <div class="acts">
          <button type="button" class="btn" @click="submit()">{{ QUESTION.submit }}</button>
          <button type="button" class="btn ghost" @click="submit(true)">{{ QUESTION.skip }}</button>
        </div>
      </template>
      <div v-if="room.isHost" class="hostp">
        <p aria-live="polite">{{ status }}</p>
        <div class="acts tight">
          <button type="button" class="btn ghost" @click="room.act('game:reveal', {})">
            {{ QUESTION.reveal }}
          </button>
          <ConfirmButton
            :label="QUESTION.end"
            :confirm-label="QUESTION.confirmEndQuestion"
            @confirm="room.act('game:end', {})"
          />
        </div>
      </div>
      <p v-else class="hint" aria-live="polite">{{ status }}</p>
    </div>
  </div>
</template>

<style scoped>
.sentbox {
  max-width: 560px;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--ok);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--relief);
}

.sentbox .big {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  font-stretch: var(--wide);
}

.sentbox .hint {
  margin-bottom: 0;
}

.hostp {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  justify-content: space-between;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.hostp p {
  margin: 0;
  font-weight: 500;
}
</style>
