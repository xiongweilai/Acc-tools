<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import ConfirmSheet from '../components/ConfirmSheet.vue'
import { useAppStore } from '../stores/app'
import { useSyncStore } from '../stores/sync'
import type { ImportPreview } from '../lib/models'
import { fmtDateTime, timeAgo } from '../lib/format'

const store = useAppStore()
const sync = useSyncStore()
const router = useRouter()

const name = ref(store.settings.displayName)
const fileInput = ref<HTMLInputElement | null>(null)
const importPreview = ref<ImportPreview | null>(null)
const importError = ref('')
const purgeTarget = ref<{ type: 'software' | 'account' | 'email'; id: string; name: string } | null>(null)

const syncUrl = ref(store.settings.supabaseUrl)
const syncKey = ref(store.settings.supabaseKey)
const syncEmail = ref('')
const syncPassword = ref('')
const syncBusy = ref(false)

const trashed = computed(() => store.trashed)
const audit = computed(() => store.audit.slice(0, 20))

async function saveName() {
  await store.saveSettings({ displayName: name.value.trim() })
  store.notify('已保存')
}

async function setAutoLock(e: Event) {
  const v = Number((e.target as HTMLSelectElement).value)
  await store.saveSettings({ autoLockMinutes: v })
  store.notify('已更新自动锁定时间')
}

function pickFile() {
  fileInput.value?.click()
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  importError.value = ''
  try {
    const text = await file.text()
    importPreview.value = store.prepareImport(text)
  } catch (err) {
    importError.value = err instanceof Error ? err.message : '读取失败'
    store.notify(importError.value)
  }
}

async function doImport() {
  if (!importPreview.value) return
  const result = await store.applyImport(importPreview.value)
  importPreview.value = null
  store.notify(`导入完成：新增 ${result.added} 条，跳过重复 ${result.skipped} 条`)
}

function trashName(t: { type: string; row: { name?: string; label?: string; address?: string } }): string {
  if (t.type === 'software') return t.row.name ?? '未命名软件'
  if (t.type === 'account') return t.row.label ?? '未命名账号'
  return t.row.address ?? '未命名邮箱'
}

async function saveSyncConfig() {
  await store.saveSettings({ supabaseUrl: syncUrl.value.trim(), supabaseKey: syncKey.value.trim() })
  store.notify('同步配置已保存')
}

async function login() {
  syncBusy.value = true
  try {
    await sync.signIn(syncEmail.value, syncPassword.value)
    store.notify(sync.message)
    syncPassword.value = ''
  } catch (e) {
    store.notify(e instanceof Error ? e.message : '登录失败')
  } finally {
    syncBusy.value = false
  }
}

async function register() {
  syncBusy.value = true
  try {
    await sync.signUp(syncEmail.value, syncPassword.value)
    store.notify(sync.message)
    syncPassword.value = ''
  } catch (e) {
    store.notify(e instanceof Error ? e.message : '注册失败')
  } finally {
    syncBusy.value = false
  }
}

async function doSync() {
  syncBusy.value = true
  try {
    await sync.syncNow()
    store.notify(sync.message)
  } catch (e) {
    store.notify(e instanceof Error ? e.message : '同步失败')
  } finally {
    syncBusy.value = false
  }
}

async function doPurge() {
  if (!purgeTarget.value) return
  await store.purge(purgeTarget.value.type, purgeTarget.value.id)
  purgeTarget.value = null
  store.notify('已永久删除')
}
</script>

<template>
  <header class="page-head">
    <div class="grow">
      <h1 class="title-lg">我的</h1>
      <p class="sub">{{ store.stats.software }} 软件 · {{ store.stats.accounts }} 账号 · {{ store.stats.emails }} 邮箱</p>
    </div>
  </header>

  <div class="section">身份</div>
  <div class="card card-pad">
    <div class="field" style="margin: 0">
      <label>显示名称</label>
      <div style="display: flex; gap: 10px">
        <input v-model="name" class="input" placeholder="怎么称呼你" />
        <button class="btn btn-primary" type="button" @click="saveName">保存</button>
      </div>
    </div>
  </div>

  <div class="section">保险库</div>
  <div class="list">
    <button class="row" type="button" @click="router.push('/vault')">
      <span class="avatar gray"><Icon name="shield" :size="18" /></span>
      <span class="grow">
        <span class="row-title">{{ !store.vaultConfig ? '创建保险库' : store.vaultUnlocked ? '已解锁' : '已锁定' }}</span>
        <span class="row-sub">{{ store.secrets.length }} 条密文 · 云端只存密文</span>
      </span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
    <div class="row row-static">
      <span class="grow"><span class="row-title">自动锁定</span><span class="row-sub">无操作后锁住保险库</span></span>
      <select class="select" style="width: 110px" :value="store.settings.autoLockMinutes" @change="setAutoLock">
        <option :value="5">5 分钟</option>
        <option :value="15">15 分钟</option>
        <option :value="30">30 分钟</option>
        <option :value="60">60 分钟</option>
      </select>
    </div>
  </div>

  <div class="section">数据</div>
  <div class="list">
    <button class="row" type="button" @click="store.exportBackupFile()">
      <span class="avatar gray"><Icon name="download" :size="18" /></span>
      <span class="grow"><span class="row-title">导出备份</span><span class="row-sub">含版本号；密码以密文形式导出</span></span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
    <button class="row" type="button" @click="pickFile">
      <span class="avatar gray"><Icon name="upload" :size="18" /></span>
      <span class="grow"><span class="row-title">导入备份</span><span class="row-sub">先检查格式、版本与重复，再确认导入</span></span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </button>
    <input ref="fileInput" type="file" accept="application/json,.json" style="display: none" @change="onFile" />
  </div>

  <div class="section">回收站 {{ trashed.length }}</div>
  <div v-if="trashed.length" class="list">
    <div v-for="t in trashed" :key="t.row.id" class="row row-static">
      <span class="avatar gray" style="background: var(--danger-soft); color: var(--danger)"><Icon name="trash" :size="17" /></span>
      <span class="grow">
        <span class="row-title">{{ trashName(t) }}</span>
        <span class="row-sub">{{ t.type === 'software' ? '软件' : t.type === 'account' ? '账号' : '邮箱' }} · {{ timeAgo(t.row.deletedAt ?? 0) }}</span>
      </span>
      <button class="btn-ghost" type="button" @click="store.restore(t.type, t.row.id)">恢复</button>
      <button class="btn-ghost" style="color: var(--danger)" type="button" @click="purgeTarget = { type: t.type, id: t.row.id, name: trashName(t) }">删除</button>
    </div>
  </div>
  <div v-else class="list"><div class="empty">回收站是空的</div></div>

  <div class="section">同步（Supabase）</div>
  <div class="card card-pad">
    <p class="muted" style="margin: 0 0 12px">
      前端部署在 Cloudflare Pages，数据落在 Supabase（ap-southeast-1）。未配置时应用完全离线可用。
    </p>
    <div class="field">
      <label>Project URL</label>
      <input v-model="syncUrl" class="input" placeholder="https://xxxx.supabase.co" />
    </div>
    <div class="field">
      <label>Anon key</label>
      <input v-model="syncKey" class="input" placeholder="eyJhbGciOi..." />
    </div>
    <button class="btn btn-block" style="margin-bottom: 14px" type="button" @click="saveSyncConfig">保存配置</button>
    <div class="field">
      <label>同步账号</label>
      <input v-model="syncEmail" class="input" type="email" placeholder="you@example.com" autocomplete="username" />
    </div>
    <div class="field">
      <label>密码</label>
      <input v-model="syncPassword" class="input" type="password" autocomplete="current-password" />
    </div>
    <div style="display: flex; gap: 10px">
      <button class="btn btn-block" type="button" :disabled="syncBusy" @click="login">登录</button>
      <button class="btn btn-block" type="button" :disabled="syncBusy" @click="register">注册</button>
    </div>
    <div style="display: flex; gap: 10px; margin-top: 10px">
      <button class="btn btn-block btn-primary" type="button" :disabled="syncBusy" @click="doSync">
        {{ sync.state === 'syncing' ? '同步中…' : '立即手动同步' }}
      </button>
    </div>
    <p class="hint" style="margin-top: 10px">
      {{ sync.message || (store.settings.lastSyncAt ? `上次同步 ${timeAgo(store.settings.lastSyncAt)}` : '还没有同步过') }}
    </p>
  </div>

  <div class="section">本地操作日志</div>
  <div class="list">
    <div v-for="a in audit" :key="a.id" class="row row-static">
      <span class="grow">
        <span class="row-title" style="font-size: 15px">{{ a.summary }}</span>
        <span class="row-sub">{{ fmtDateTime(a.at) }}</span>
      </span>
    </div>
    <div v-if="!audit.length" class="empty">还没有操作记录</div>
  </div>

  <div class="section">关于</div>
  <div class="card card-pad">
    <div class="kv"><span>版本</span><span>Account Atlas 2.2.0</span></div>
    <div class="kv"><span>本地存储</span><span>IndexedDB</span></div>
    <div class="kv"><span>加密</span><span>Argon2id + AES-256-GCM</span></div>
  </div>
  <p class="muted" style="margin: 14px 0 0">
    这里只管理账号资产与关系，不代替密码管理器，也不会登录真实网站；Atlas 中删除记录不影响网站上的账号。
  </p>

  <Sheet v-if="importPreview" title="导入预览" subtitle="确认前不会改动现有数据" @close="importPreview = null">
    <div class="kv"><span>软件</span><span>{{ importPreview.counts.software }} 条（重复 {{ importPreview.duplicates.software }}）</span></div>
    <div class="kv"><span>账号</span><span>{{ importPreview.counts.accounts }} 条（重复 {{ importPreview.duplicates.accounts }}）</span></div>
    <div class="kv"><span>邮箱</span><span>{{ importPreview.counts.emails }} 条（重复 {{ importPreview.duplicates.emails }}）</span></div>
    <div class="kv"><span>关联</span><span>{{ importPreview.counts.relations }} 条</span></div>
    <div class="kv"><span>密文</span><span>{{ importPreview.counts.secrets }} 条</span></div>
    <p class="hint" style="margin-top: 12px">
      重复记录会按指纹跳过；其余记录会生成新的 id 后导入，不会覆盖现有数据。密文需要原安全口令或恢复密钥才能解密。
    </p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="importPreview = null">取消</button>
      <button class="btn btn-block btn-primary" type="button" @click="doImport">确认导入</button>
    </template>
  </Sheet>

  <ConfirmSheet
    v-if="purgeTarget"
    title="永久删除？"
    :message="`「${purgeTarget.name}」将从本地数据库删除，无法撤销。关联关系会一并清理，其它实体不受影响。`"
    confirm-text="永久删除"
    danger
    @close="purgeTarget = null"
    @confirm="doPurge"
  />
</template>
