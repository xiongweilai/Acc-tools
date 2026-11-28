<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { useAppStore } from '../stores/app'
import type { Todo } from '../lib/models'

const store = useAppStore()
const router = useRouter()

const groups = computed(() => {
  const warn = store.todos.filter((t) => t.severity === 'warn')
  const info = store.todos.filter((t) => t.severity !== 'warn')
  return [
    { key: 'warn', label: '需要处理', items: warn },
    { key: 'info', label: '建议完善', items: info }
  ].filter((g) => g.items.length)
})

function go(t: Todo) {
  if (t.targetType === 'account') router.push(`/account/${t.targetId}`)
  else if (t.targetType === 'sync') router.push('/me')
  else if (t.targetType === 'email') router.push('/relations')
  else router.push(`/software/${t.targetId}`)
}
</script>

<template>
  <header class="page-head">
    <div class="grow">
      <h1 class="title-lg">待办</h1>
      <p class="sub">由真实数据状态自动生成，共 {{ store.todos.length }} 条</p>
    </div>
  </header>

  <div v-for="g in groups" :key="g.key">
    <div class="section">{{ g.label }}</div>
    <div class="list">
      <div v-for="t in g.items" :key="t.id" class="row row-static">
        <span class="badge" :class="t.severity === 'warn' ? 'warn' : 'accent'" style="height: 26px">{{ t.kind === 'conflict' ? '冲突' : '待办' }}</span>
        <span class="grow" @click="go(t)" style="cursor: pointer">
          <span class="row-title">{{ t.title }}</span>
          <span class="row-sub">{{ t.detail }}</span>
        </span>
        <button class="btn-ghost" type="button" @click="store.ignoreTodo(t.id)">忽略</button>
      </div>
    </div>
  </div>

  <div v-if="!store.todos.length" class="list">
    <div class="empty"><b>没有待办</b>所有账号都处于完整登记状态</div>
  </div>

  <p class="muted" style="margin-top: 18px">
    待办只由真实状态驱动：完成注册、补上邮箱关联、登记密码后会自动消失；点「忽略」只是暂时隐藏，不会改动原始数据。
  </p>
</template>
