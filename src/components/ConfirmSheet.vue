<script setup lang="ts">
import Sheet from './Sheet.vue'

withDefaults(defineProps<{ title: string; message?: string; confirmText?: string; danger?: boolean }>(), {
  message: '',
  confirmText: '确认',
  danger: false
})
const emit = defineEmits<{ (e: 'confirm'): void; (e: 'close'): void }>()
</script>

<template>
  <Sheet :title="title" @close="emit('close')">
    <p class="sub" style="margin: 0 0 8px">{{ message }}</p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="emit('close')">取消</button>
      <button class="btn btn-block" :class="danger ? 'btn-danger' : 'btn-primary'" type="button" @click="emit('confirm')">
        {{ confirmText }}
      </button>
    </template>
  </Sheet>
</template>
