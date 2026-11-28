<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BottomNav from './components/BottomNav.vue'
import ToastHost from './components/ToastHost.vue'
import { useAppStore } from './stores/app'

const store = useAppStore()
const route = useRoute()
const lastActivity = ref(Date.now())
let timer = 0

function touch() {
  lastActivity.value = Date.now()
}

onMounted(async () => {
  await store.init()
  window.addEventListener('pointerdown', touch, { passive: true })
  window.addEventListener('keydown', touch)
  timer = window.setInterval(() => {
    if (!store.vaultUnlocked) return
    const limit = (store.settings.autoLockMinutes || 15) * 60_000
    if (Date.now() - lastActivity.value > limit) {
      store.lockVault()
      store.notify('保险库已自动锁定')
    }
  }, 30_000)
})

onUnmounted(() => {
  window.clearInterval(timer)
  window.removeEventListener('pointerdown', touch)
  window.removeEventListener('keydown', touch)
})
</script>

<template>
  <div class="app-shell">
    <div class="app-view">
      <router-view />
    </div>
    <BottomNav v-if="store.ready && !route.meta.hideNav" />
    <ToastHost />
    <div v-if="!store.ready" class="boot">正在打开本地数据库…</div>
  </div>
</template>
