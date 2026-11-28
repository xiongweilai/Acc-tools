<script setup lang="ts">
import Icon from './Icon.vue'

defineProps<{ title: string; subtitle?: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
</script>

<template>
  <teleport to="body">
    <div class="sheet-mask" @click.self="emit('close')">
      <div class="sheet" role="dialog" aria-modal="true">
        <div class="sheet-head">
          <div class="grow">
            <h3>{{ title }}</h3>
            <p v-if="subtitle" class="sub" style="margin: 2px 0 0">{{ subtitle }}</p>
          </div>
          <button class="btn-icon" type="button" aria-label="关闭" @click="emit('close')">
            <Icon name="close" :size="18" />
          </button>
        </div>
        <div class="sheet-body">
          <slot />
        </div>
        <div v-if="$slots.footer" class="sheet-foot">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </teleport>
</template>
