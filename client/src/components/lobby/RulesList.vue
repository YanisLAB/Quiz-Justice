<script setup lang="ts">
import { RULES } from '../../labels';
</script>

<template>
  <ul class="rules">
    <li v-for="([title, text], index) in RULES" :key="index">
      <b v-if="title">{{ title }}</b>{{ text }}
    </li>
  </ul>
</template>

<style scoped>
.rules {
  margin: 0 0 8px;
  padding-left: 20px;
}

li {
  margin-bottom: 6px;
}

li::marker {
  color: var(--gold);
}

b {
  font-weight: 700;
}
</style>
