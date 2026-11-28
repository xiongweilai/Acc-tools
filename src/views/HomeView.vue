<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { useAppStore } from '../stores/app'
import { timeAgo } from '../lib/format'

const store = useAppStore()
const router = useRouter()

const hour = new Date().getHours()
const greeting = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'

const cards = computed(() => [
  { label: '软件', value: store.stats.software, path: '/software' },
  { label: '账号', value: store.stats.accounts, path: '/software' },
  { label: '邮箱', value: store.stats.emails, path: '/relations' },
  { label: '待办', value: store.todos.length, path: '/todos' }
])

const topTodos = computed(() => store.todos.slice(0, 3))
</script>

<template>
  <header class="page-head">
    <div class="grow">
      <p class="sub" style="margin: 0 0 2px">{{ greeting }}{{ store.settings.displayName ? '，' + store.settings.displayName : '' }}</p>
      <h1 class="title-lg">Account Atlas</h1>
    </div>
    <button class="btn-icon" type="button" aria-label="保险库" @click="router.push('/vault')">
      <Icon :name="store.vaultUnlocked ? 'unlock' : 'lock'" :size="20" />
    </button>
  </header>

  <div class="stats">
    <button v-for="c in cards" :key="c.label" class="stat" type="button" style="border: 0; cursor: pointer" @click="router.push(c.path)">
      <b>{{ c.value }}</b>
      <span>{{ c.label }}</span>
    </button>
  </div>

  <div class="section">快捷操作</div>
  <div class="list">
    <button class="row" type="button" @click="router.push({ path: '/software', query: { new: '1' } })">
      <span class="avatar"><Icon name="plus" :size="20" /></span>
      <span class="grow"><span class="row-title">新增软件</span><span class="row-sub">从模板或手动登记</span></span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
    <button class="row" type="button" @click="router.push({ path: '/relations', query: { new: '1' } })">
      <span class="avatar green"><Icon name="mail" :size="20" /></span>
      <span class="grow"><span class="row-title">新增邮箱</span><span class="row-sub">作为账号的关联与恢复入口</span></span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
    <button class="row" type="button" @click="router.push('/vault')">
      <span class="avatar gray"><Icon name="shield" :size="20" /></span>
      <span class="grow">
        <span class="row-title">保险库</span>
        <span class="row-sub">{{ store.vaultConfig ? (store.vaultUnlocked ? '已解锁' : '已锁定') : '尚未创建' }}</span>
      </span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
  </div>

  <div class="section">
    <span>待办</span>
    <span class="link" @click="router.push('/todos')">全部 {{ store.todos.length }}</span>
  </div>
  <div v-if="topTodos.length" class="list">
    <button v-for="t in topTodos" :key="t.id" class="row" type="button" @click="router.push('/todos')">
      <span class="badge" :class="t.severity === 'warn' ? 'warn' : 'accent'" style="height: 26px">{{ t.kind === 'conflict' ? '冲突' : '待办' }}</span>
      <span class="grow">
        <span class="row-title">{{ t.title }}</span>
        <span class="row-sub">{{ t.detail }}</span>
      </span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
  </div>
  <div v-else class="list">
    <div class="empty"><b>没有待办</b>所有账号都处于完整登记状态</div>
  </div>

  <div class="section">最近变更</div>
  <div class="list">
    <div v-for="a in store.recentAudit" :key="a.id" class="row row-static">
      <span class="avatar gray" style="width: 32px; height: 32px"><Icon name="sync" :size="16" /></span>
      <span class="grow">
        <span class="row-title" style="font-size: 15px">{{ a.summary }}</span>
        <span class="row-sub">{{ timeAgo(a.at) }}</span>
      </span>
    </div>
    <div v-if="!store.recentAudit.length" class="empty">还没有操作记录</div>
  </div>
</template>
