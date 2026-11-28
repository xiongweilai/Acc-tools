<script setup lang="ts">
import { useAppStore } from '../stores/app'

const store = useAppStore()
</script>

<template>
  <div v-if="store.toast" class="toast">{{ store.toast }}</div>
</template>
