<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import { useAppStore } from '../stores/app'
import { TEMPLATES, type SoftwareTemplate } from '../lib/templates'
import { initial } from '../lib/format'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const q = ref('')
const showAdd = ref(false)
const error = ref('')
const picked = ref<SoftwareTemplate | null>(null)
const form = ref({ name: '', category: '', homepage: '', registerUrl: '', intro: '', securityNote: '', steps: '' })

const list = computed(() => {
  const key = q.value.trim().toLowerCase()
  const rows = key
    ? store.liveSoftware.filter((s) => [s.name, s.category, s.intro].join(' ').toLowerCase().includes(key))
    : store.liveSoftware
  return [...rows].sort((a, b) => b.updatedAt - a.updatedAt)
})

function openAdd() {
  picked.value = null
  form.value = { name: '', category: '', homepage: '', registerUrl: '', intro: '', securityNote: '', steps: '' }
  error.value = ''
  showAdd.value = true
}

function applyTemplate(t: SoftwareTemplate) {
  picked.value = t
  form.value = {
    name: t.name,
    category: t.category,
    homepage: t.homepage,
    registerUrl: t.registerUrl,
    intro: t.intro,
    securityNote: t.securityNote,
    steps: t.steps.join('\n')
  }
}

async function save() {
  error.value = ''
  try {
    const row = await store.addSoftware({
      name: form.value.name,
      category: form.value.category,
      homepage: form.value.homepage,
      registerUrl: form.value.registerUrl || form.value.homepage,
      intro: form.value.intro,
      securityNote: form.value.securityNote,
      steps: form.value.steps.split('\n').map((s) => s.trim()).filter(Boolean)
    })
    showAdd.value = false
    store.notify('已添加软件')
    router.push(`/software/${row.id}`)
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
      <h1 class="title-lg">软件</h1>
      <p class="sub">{{ store.stats.software }} 个软件 · {{ store.stats.accounts }} 个账号</p>
    </div>
    <button class="btn-icon" type="button" aria-label="新增软件" @click="openAdd()"><Icon name="plus" :size="20" /></button>
  </header>

  <div class="search-bar" style="margin-bottom: 12px">
    <Icon name="search" :size="17" />
    <input v-model="q" type="search" placeholder="搜索软件" />
  </div>

  <div v-if="list.length" class="list">
    <button v-for="s in list" :key="s.id" class="row" type="button" @click="router.push(`/software/${s.id}`)">
      <span class="avatar">{{ initial(s.name) }}</span>
      <span class="grow">
        <span class="row-title">{{ s.name }}</span>
        <span class="row-sub">{{ store.accountsOfSoftware(s.id).length }} 个账号 · {{ s.category || '未分类' }}</span>
      </span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
  </div>
  <div v-else class="list">
    <div class="empty">
      <b>{{ q ? '没有匹配的软件' : '还没有登记软件' }}</b>
      {{ q ? '换个关键词试试' : '从模板开始，或手动添加一个' }}
    </div>
  </div>

  <Sheet v-if="showAdd" title="新增软件" subtitle="模板只提供信息与引导，不会代替你注册" @close="showAdd = false">
    <div class="field">
      <label>选择官方模板</label>
      <div class="chips">
        <button v-for="t in TEMPLATES" :key="t.name" class="chip" :class="{ on: picked?.name === t.name }" type="button" @click="applyTemplate(t)">
          {{ t.name }}
        </button>
        <button class="chip" :class="{ on: !picked }" type="button" @click="picked = null">手动填写</button>
      </div>
    </div>
    <div class="field">
      <label>软件名称 *</label>
      <input v-model="form.name" class="input" placeholder="例如 Google" />
    </div>
    <div class="field">
      <label>类别</label>
      <input v-model="form.category" class="input" placeholder="例如 邮箱 / 社交 / 开发" />
    </div>
    <div class="field">
      <label>官网</label>
      <input v-model="form.homepage" class="input" inputmode="url" placeholder="https://" />
    </div>
    <div class="field">
      <label>注册入口</label>
      <input v-model="form.registerUrl" class="input" inputmode="url" placeholder="https://" />
    </div>
    <div class="field">
      <label>简介</label>
      <textarea v-model="form.intro" class="textarea" placeholder="这个软件是做什么的" />
    </div>
    <div class="field">
      <label>安全建议</label>
      <textarea v-model="form.securityNote" class="textarea" placeholder="例如：开启两步验证，保存恢复码" />
    </div>
    <div class="field">
      <label>注册步骤（每行一步）</label>
      <textarea v-model="form.steps" class="textarea" placeholder="准备备用邮箱&#10;填写资料&#10;验证手机号" />
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="showAdd = false">取消</button>
      <button class="btn btn-block btn-primary" type="button" @click="save">保存</button>
    </template>
  </Sheet>
</template>
