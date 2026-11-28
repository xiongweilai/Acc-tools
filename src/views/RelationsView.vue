<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import { useAppStore } from '../stores/app'
import { RELATION_LABEL } from '../lib/models'
import { timeAgo } from '../lib/format'

const store = useAppStore()
const route = useRoute()

const q = ref('')
const showAdd = ref(false)
const openEmailId = ref('')
const error = ref('')
const form = ref({ address: '', provider: '', note: '' })

const emails = computed(() => {
  const key = q.value.trim().toLowerCase()
  return store.liveEmails.filter((e) => !key || e.address.toLowerCase().includes(key))
})

const openEmail = computed(() => (openEmailId.value ? store.emailById(openEmailId.value) : undefined))
const openLinks = computed(() => (openEmailId.value ? store.accountsOfEmail(openEmailId.value) : []))

function labelOf(type: 'account' | 'email', id: string): string {
  if (type === 'account') return store.accountById(id)?.label ?? '已删除账号'
  return store.emailById(id)?.address ?? '已删除邮箱'
}

const relations = computed(() =>
  [...store.liveRelations]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 60)
    .map((r) => ({
      id: r.id,
      from: labelOf(r.fromType, r.fromId),
      to: labelOf(r.toType, r.toId),
      kind: RELATION_LABEL[r.kind],
      at: r.updatedAt
    }))
)

function openAdd() {
  form.value = { address: '', provider: '', note: '' }
  error.value = ''
  showAdd.value = true
}

async function save() {
  error.value = ''
  try {
    await store.addEmail(form.value)
    showAdd.value = false
    store.notify('已添加邮箱')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}

onMounted(() => {
  if (route.query.new === '1') openAdd()
})
watch(
  () => route.query.new,
  (v) => {
    if (v === '1') openAdd()
  }
)
</script>

<template>
  <header class="page-head">
    <div class="grow">
      <h1 class="title-lg">关系</h1>
      <p class="sub">{{ store.stats.emails }} 个邮箱 · {{ store.stats.relations }} 条关联</p>
    </div>
    <button class="btn-icon" type="button" aria-label="新增邮箱" @click="openAdd()"><Icon name="plus" :size="20" /></button>
  </header>

  <div class="search-bar" style="margin-bottom: 12px">
    <Icon name="search" :size="17" />
    <input v-model="q" type="search" placeholder="搜索邮箱" />
  </div>

  <div class="section">邮箱</div>
  <div v-if="emails.length" class="list">
    <button v-for="e in emails" :key="e.id" class="row" type="button" @click="openEmailId = e.id">
      <span class="avatar green"><Icon name="mail" :size="18" /></span>
      <span class="grow">
        <span class="row-title">{{ e.address }}</span>
        <span class="row-sub">{{ store.accountsOfEmail(e.id).length }} 个账号关联 · {{ e.provider || '未知服务商' }}</span>
      </span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
  </div>
  <div v-else class="list">
    <div class="empty"><b>还没有邮箱</b>先把常用邮箱登记进来</div>
  </div>

  <div class="section">关联记录</div>
  <div v-if="relations.length" class="list">
    <div v-for="r in relations" :key="r.id" class="row row-static">
      <span class="badge accent">{{ r.kind }}</span>
      <span class="grow">
        <span class="row-title" style="font-size: 15px">{{ r.from }} ↔ {{ r.to }}</span>
        <span class="row-sub">{{ timeAgo(r.at) }}</span>
      </span>
    </div>
  </div>
  <div v-else class="list">
    <div class="empty">还没有任何关联，去账号详情页添加</div>
  </div>

  <Sheet v-if="showAdd" title="新增邮箱" subtitle="邮箱是账号的注册与恢复入口" @close="showAdd = false">
    <div class="field">
      <label>邮箱地址 *</label>
      <input v-model="form.address" class="input" inputmode="email" autocomplete="off" placeholder="name@example.com" />
    </div>
    <div class="field">
      <label>服务商</label>
      <input v-model="form.provider" class="input" placeholder="例如 Gmail / Outlook / 自建" />
    </div>
    <div class="field">
      <label>备注</label>
      <textarea v-model="form.note" class="textarea" placeholder="用途、绑定情况" />
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="showAdd = false">取消</button>
      <button class="btn btn-block btn-primary" type="button" @click="save">保存</button>
    </template>
  </Sheet>

  <Sheet v-if="openEmail" :title="openEmail.address" subtitle="关联的账号" @close="openEmailId = ''">
    <div v-if="openLinks.length" class="list" style="box-shadow: none; background: transparent">
      <div v-for="item in openLinks" :key="item.relationId" class="row row-static" style="border-radius: 12px; margin-bottom: 8px; border: 1px solid var(--line)">
        <span class="grow">
          <span class="row-title">{{ item.account.label }}</span>
          <span class="row-sub">{{ RELATION_LABEL[item.kind] }} · {{ store.softwareById(item.account.softwareId)?.name ?? '未知软件' }}</span>
        </span>
        <button class="btn-ghost" type="button" @click="store.unlink(item.relationId)">解除</button>
      </div>
    </div>
    <div v-else class="empty">这个邮箱还没有关联任何账号</div>
  </Sheet>
</template>
