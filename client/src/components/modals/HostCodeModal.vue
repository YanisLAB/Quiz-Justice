<script setup lang="ts">
import { ref } from 'vue';
import { HOST_CODE } from '../../labels';
import ModalDialog from '../ui/ModalDialog.vue';

defineProps<{ error?: string }>();
const emit = defineEmits<{ close: []; confirm: [code: string] }>();

const code = ref('');
const message = ref('');

function confirm() {
  const value = code.value.trim();
  if (!value) {
    message.value = HOST_CODE.empty;
    return;
  }
  emit('confirm', value);
}
</script>

<template>
  <ModalDialog :title="HOST_CODE.title" @close="emit('close')">
    <p class="lead">{{ HOST_CODE.lead }}</p>
    <form @submit.prevent="confirm">
      <label class="lab" for="host-code">{{ HOST_CODE.label }}</label>
      <div class="field">
        <input id="host-code" v-model="code" type="password" autocomplete="off" maxlength="200" />
      </div>
      <p class="msg" role="status">{{ message || error }}</p>
      <div class="acts tight">
        <button type="submit" class="btn">{{ HOST_CODE.confirm }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
