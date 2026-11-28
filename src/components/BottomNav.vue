<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const items = [
  { path: '/', label: '首页', icon: 'home' },
  { path: '/software', label: '软件', icon: 'grid' },
  { path: '/relations', label: '关系', icon: 'link' },
  { path: '/todos', label: '待办', icon: 'check' },
  { path: '/me', label: '我的', icon: 'user' }
]

const active = computed(() => {
  const p = route.path
  if (p === '/') return '/'
  if (p.startsWith('/software') || p.startsWith('/account')) return '/software'
  return items.find((i) => p.startsWith(i.path) && i.path !== '/')?.path ?? ''
})
</script>

<template>
  <nav class="bottom-nav">
    <div class="bottom-nav-inner">
      <button
        v-for="item in items"
        :key="item.path"
        class="nav-item"
        :class="{ on: active === item.path }"
        type="button"
        @click="router.push(item.path)"
      >
        <Icon :name="item.icon" :size="23" />
        <span>{{ item.label }}</span>
        <span v-if="item.path === '/todos' && store.todos.length" class="nav-badge">{{ store.todos.length }}</span>
      </button>
    </div>
  </nav>
</template>
