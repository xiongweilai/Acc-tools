<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import ConfirmSheet from '../components/ConfirmSheet.vue'
import { useAppStore } from '../stores/app'
import { REGISTER_LABEL, USAGE_LABEL, type RegisterStatus, type UsageStatus } from '../lib/models'
import { initial, timeAgo } from '../lib/format'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)

const software = computed(() => store.softwareById(id))
const accounts = computed(() => store.accountsOfSoftware(id))

const showAdd = ref(false)
const showEdit = ref(false)
const confirmArchive = ref(false)
const confirmTrash = ref(false)
const error = ref('')

const accountForm = ref({ label: '', username: '', registerStatus: 'unsure' as RegisterStatus, usageStatus: 'active' as UsageStatus, note: '' })
const editForm = ref({ name: '', category: '', homepage: '', registerUrl: '', intro: '', securityNote: '' })

function openAdd() {
  accountForm.value = { label: '', username: '', registerStatus: 'unsure', usageStatus: 'active', note: '' }
  error.value = ''
  showAdd.value = true
}

function openEdit() {
  const s = software.value
  if (!s) return
  editForm.value = { name: s.name, category: s.category, homepage: s.homepage, registerUrl: s.registerUrl, intro: s.intro, securityNote: s.securityNote }
  showEdit.value = true
}

async function addAccount() {
  error.value = ''
  try {
    const row = await store.addAccount(id, accountForm.value)
    showAdd.value = false
    store.notify('已添加账号')
    router.push(`/account/${row.id}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}

async function saveEdit() {
  await store.updateSoftware(id, { ...editForm.value })
  showEdit.value = false
  store.notify('已保存')
}

async function doArchive() {
  await store.archive('software', id)
  confirmArchive.value = false
  store.notify('已归档，可在软件列表过滤后找回')
  router.push('/software')
}

async function doTrash() {
  await store.moveToTrash('software', id)
  confirmTrash.value = false
  store.notify('已移入回收站')
  router.push('/software')
}
</script>

<template>
  <div v-if="!software" class="empty"><b>软件不存在</b>可能已被删除</div>
  <template v-else>
    <header class="page-head">
      <button class="btn-icon" type="button" aria-label="返回" @click="router.back()"><Icon name="back" :size="20" /></button>
      <div class="grow">
        <h1 class="title-lg" style="font-size: 24px">{{ software.name }}</h1>
        <p class="sub">{{ software.category || '未分类' }} · 更新于 {{ timeAgo(software.updatedAt) }}</p>
      </div>
      <button class="btn-icon" type="button" aria-label="编辑" @click="openEdit"><Icon name="edit" :size="19" /></button>
    </header>

    <div class="card card-pad">
      <p class="sub" style="margin: 0">{{ software.intro || '还没有简介' }}</p>
      <div class="hr" />
      <div class="kv"><span>官网</span><span>{{ software.homepage || '—' }}</span></div>
      <div class="kv"><span>注册入口</span><span>{{ software.registerUrl || '—' }}</span></div>
      <div v-if="software.securityNote" class="hr" />
      <p v-if="software.securityNote" class="muted" style="margin: 0">{{ software.securityNote }}</p>
    </div>

    <div v-if="software.steps.length" class="section">注册步骤</div>
    <div v-if="software.steps.length" class="list">
      <div v-for="(s, i) in software.steps" :key="i" class="row row-static">
        <span class="badge accent">{{ i + 1 }}</span>
        <span class="grow"><span class="row-title" style="font-weight: 500">{{ s }}</span></span>
      </div>
    </div>

    <div class="section">
      <span>账号 {{ accounts.length }}</span>
      <span class="link" @click="openAdd">添加</span>
    </div>
    <div v-if="accounts.length" class="list">
      <button v-for="a in accounts" :key="a.id" class="row" type="button" @click="router.push(`/account/${a.id}`)">
        <span class="avatar warm">{{ initial(a.label) }}</span>
        <span class="grow">
          <span class="row-title">{{ a.label }}</span>
          <span class="row-sub">{{ a.username || '未填写登录名' }}</span>
        </span>
        <span class="badge" :class="a.registerStatus === 'created' ? 'ok' : a.registerStatus === 'pending' ? 'warn' : ''">
          {{ REGISTER_LABEL[a.registerStatus] }}
        </span>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </button>
    </div>
    <div v-else class="list">
      <div class="empty"><b>还没有账号</b>注册完成后把账号登记进来</div>
    </div>

    <div class="section">生命周期</div>
    <div class="list">
      <button class="row" type="button" @click="confirmArchive = true">
        <span class="avatar gray"><Icon name="archive" :size="18" /></span>
        <span class="grow"><span class="row-title">归档</span><span class="row-sub">默认隐藏，保留历史与关系</span></span>
      </button>
      <button class="row" type="button" @click="confirmTrash = true">
        <span class="avatar gray" style="background: var(--danger-soft); color: var(--danger)"><Icon name="trash" :size="18" /></span>
        <span class="grow"><span class="row-title">移入回收站</span><span class="row-sub">可恢复，不会删除真实网站账号</span></span>
      </button>
    </div>

    <Sheet v-if="showAdd" title="添加账号" :subtitle="`归属：${software.name}`" @close="showAdd = false">
      <div class="field">
        <label>账号名称 *</label>
        <input v-model="accountForm.label" class="input" placeholder="例如 主账号 / 工作号" />
      </div>
      <div class="field">
        <label>登录名 / 用户名</label>
        <input v-model="accountForm.username" class="input" placeholder="登录时输入的账号" />
      </div>
      <div class="field">
        <label>注册状态</label>
        <div class="chips">
          <button
            v-for="(label, key) in REGISTER_LABEL"
            :key="key"
            class="chip"
            :class="{ on: accountForm.registerStatus === key }"
            type="button"
            @click="accountForm.registerStatus = key"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div class="field">
        <label>使用状态</label>
        <select v-model="accountForm.usageStatus" class="select">
          <option v-for="(label, key) in USAGE_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div class="field">
        <label>备注</label>
        <textarea v-model="accountForm.note" class="textarea" placeholder="用途、注意事项" />
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <template #footer>
        <button class="btn btn-block" type="button" @click="showAdd = false">取消</button>
        <button class="btn btn-block btn-primary" type="button" @click="addAccount">保存</button>
      </template>
    </Sheet>

    <Sheet v-if="showEdit" title="编辑软件" @close="showEdit = false">
      <div class="field"><label>名称</label><input v-model="editForm.name" class="input" /></div>
      <div class="field"><label>类别</label><input v-model="editForm.category" class="input" /></div>
      <div class="field"><label>官网</label><input v-model="editForm.homepage" class="input" /></div>
      <div class="field"><label>注册入口</label><input v-model="editForm.registerUrl" class="input" /></div>
      <div class="field"><label>简介</label><textarea v-model="editForm.intro" class="textarea" /></div>
      <div class="field"><label>安全建议</label><textarea v-model="editForm.securityNote" class="textarea" /></div>
      <template #footer>
        <button class="btn btn-block" type="button" @click="showEdit = false">取消</button>
        <button class="btn btn-block btn-primary" type="button" @click="saveEdit">保存</button>
      </template>
    </Sheet>

    <ConfirmSheet
      v-if="confirmArchive"
      title="归档这个软件？"
      :message="`「${software.name}」会从普通列表中隐藏，账号与关联关系都会保留。`"
      confirm-text="归档"
      @close="confirmArchive = false"
      @confirm="doArchive"
    />
    <ConfirmSheet
      v-if="confirmTrash"
      title="移入回收站？"
      :message="`「${software.name}」下的 ${accounts.length} 个账号不会一起删除，之后需要单独处理。Atlas 里的删除不会影响真实网站账号。`"
      confirm-text="移入回收站"
      danger
      @close="confirmTrash = false"
      @confirm="doTrash"
    />
  </template>
</template>
