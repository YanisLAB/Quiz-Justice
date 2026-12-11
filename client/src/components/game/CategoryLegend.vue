<script setup lang="ts">
import { categoryColor } from '../../../../shared/palette';

defineProps<{ categories: string[] }>();
</script>

<template>
  <div class="legend">
    <span v-for="(name, index) in categories" :key="index">
      <i :style="{ background: categoryColor(index) }" />{{ name }}
    </span>
  </div>
</template>

<style scoped>
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin-top: 14px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.legend i {
  width: 14px;
  height: 4px;
  border-radius: 2px;
  flex: none;
}
</style>
