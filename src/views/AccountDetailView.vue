<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import ConfirmSheet from '../components/ConfirmSheet.vue'
import { useAppStore } from '../stores/app'
import { REGISTER_LABEL, RELATION_LABEL, SECRET_LABEL, USAGE_LABEL, type RegisterStatus, type RelationKind, type SecretKind, type UsageStatus } from '../lib/models'
import { initial, timeAgo } from '../lib/format'
import { copyWithClear } from '../lib/clipboard'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)

const account = computed(() => store.accountById(id))
const software = computed(() => (account.value ? store.softwareById(account.value.softwareId) : undefined))
const linkedEmails = computed(() => store.emailsOfAccount(id))
const secrets = computed(() => store.secretsOf('account', id))

const showEdit = ref(false)
const showLink = ref(false)
const showSecret = ref(false)
const confirmArchive = ref(false)
const confirmTrash = ref(false)
const error = ref('')

const editForm = ref({ label: '', username: '', registerStatus: 'unsure' as RegisterStatus, usageStatus: 'active' as UsageStatus, note: '' })
const linkForm = ref({ emailId: '', kind: 'register' as RelationKind })
const secretForm = ref({ kind: 'password' as SecretKind, label: '', value: '' })

function openEdit() {
  if (!account.value) return
  editForm.value = {
    label: account.value.label,
    username: account.value.username,
    registerStatus: account.value.registerStatus,
    usageStatus: account.value.usageStatus,
    note: account.value.note
  }
  showEdit.value = true
}

async function saveEdit() {
  await store.updateAccount(id, { ...editForm.value })
  showEdit.value = false
  store.notify('已保存')
}

function openLink() {
  linkForm.value = { emailId: store.liveEmails[0]?.id ?? '', kind: 'register' }
  error.value = ''
  showLink.value = true
}

async function doLink() {
  error.value = ''
  if (!linkForm.value.emailId) {
    error.value = '请先选择邮箱'
    return
  }
  await store.link('account', id, 'email', linkForm.value.emailId, linkForm.value.kind)
  showLink.value = false
  store.notify('已建立关联')
}

function openSecret() {
  secretForm.value = { kind: 'password', label: '', value: '' }
  error.value = ''
  showSecret.value = true
}

async function saveSecret() {
  error.value = ''
  try {
    await store.addSecret('account', id, secretForm.value.kind, secretForm.value.label, secretForm.value.value)
    showSecret.value = false
    store.notify('已加密保存')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}

async function copySecret(secretId: string) {
  try {
    const value = await store.revealSecret(secretId)
    await copyWithClear(value, 30)
    store.notify('已复制，30 秒后自动清空剪贴板')
  } catch (e) {
    store.notify(e instanceof Error ? e.message : '复制失败')
  }
}

async function removeSecret(secretId: string) {
  await store.removeSecret(secretId)
  store.notify('已删除条目')
}

async function doArchive() {
  await store.archive('account', id)
  confirmArchive.value = false
  store.notify('已归档')
  router.push('/software')
}

async function doTrash() {
  await store.moveToTrash('account', id)
  confirmTrash.value = false
  store.notify('已移入回收站')
  router.push('/software')
}
</script>

<template>
  <div v-if="!account" class="empty"><b>账号不存在</b>可能已被删除</div>
  <template v-else>
    <header class="page-head">
      <button class="btn-icon" type="button" aria-label="返回" @click="router.back()"><Icon name="back" :size="20" /></button>
      <div class="grow">
        <h1 class="title-lg" style="font-size: 24px">{{ account.label }}</h1>
        <p class="sub">
          {{ software?.name ?? '未知软件' }} · 更新于 {{ timeAgo(account.updatedAt) }}
        </p>
      </div>
      <button class="btn-icon" type="button" aria-label="编辑" @click="openEdit"><Icon name="edit" :size="19" /></button>
    </header>

    <div class="card card-pad">
      <div class="kv"><span>登录名</span><span>{{ account.username || '—' }}</span></div>
      <div class="kv"><span>注册状态</span><span>{{ REGISTER_LABEL[account.registerStatus] }}</span></div>
      <div class="kv"><span>使用状态</span><span>{{ USAGE_LABEL[account.usageStatus] }}</span></div>
      <div class="kv"><span>备注</span><span>{{ account.note || '—' }}</span></div>
    </div>

    <div class="section">
      <span>关联邮箱 {{ linkedEmails.length }}</span>
      <span class="link" @click="openLink">添加关联</span>
    </div>
    <div v-if="linkedEmails.length" class="list">
      <div v-for="item in linkedEmails" :key="item.relationId" class="row row-static">
        <span class="avatar green"><Icon name="mail" :size="18" /></span>
        <span class="grow">
          <span class="row-title">{{ item.email.address }}</span>
          <span class="row-sub">{{ RELATION_LABEL[item.kind] }}用途</span>
        </span>
        <button class="btn-ghost" type="button" @click="store.unlink(item.relationId)">解除</button>
      </div>
    </div>
    <div v-else class="list">
      <div class="empty"><b>还没有关联邮箱</b>注册、恢复都建议至少关联一个</div>
    </div>

    <div class="section">
      <span>安全资料 {{ secrets.length }}</span>
      <span v-if="store.vaultUnlocked" class="link" @click="openSecret">登记</span>
    </div>

    <div v-if="!store.vaultConfig" class="list">
      <button class="row" type="button" @click="router.push('/vault')">
        <span class="avatar gray"><Icon name="shield" :size="18" /></span>
        <span class="grow"><span class="row-title">先创建保险库</span><span class="row-sub">密码、恢复码只存密文</span></span>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </button>
    </div>
    <div v-else-if="!store.vaultUnlocked" class="list">
      <button class="row" type="button" @click="router.push('/vault')">
        <span class="avatar gray"><Icon name="lock" :size="18" /></span>
        <span class="grow"><span class="row-title">保险库已锁定</span><span class="row-sub">解锁后才能读取或登记</span></span>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </button>
    </div>
    <div v-else class="list">
      <div v-for="s in secrets" :key="s.id" class="row row-static">
        <span class="avatar gray">{{ initial(SECRET_LABEL[s.kind]) }}</span>
        <span class="grow">
          <span class="row-title">{{ s.label }}</span>
          <span class="row-sub">{{ SECRET_LABEL[s.kind] }} · {{ timeAgo(s.updatedAt) }}</span>
        </span>
        <button class="btn-icon" type="button" aria-label="复制" @click="copySecret(s.id)"><Icon name="copy" :size="17" /></button>
        <button class="btn-icon" type="button" aria-label="删除" @click="removeSecret(s.id)"><Icon name="trash" :size="17" /></button>
      </div>
      <div v-if="!secrets.length" class="empty"><b>还没有安全资料</b>登记这个账号的密码或恢复码</div>
    </div>

    <div class="section">生命周期</div>
    <div class="list">
      <button class="row" type="button" @click="confirmArchive = true">
        <span class="avatar gray"><Icon name="archive" :size="18" /></span>
        <span class="grow"><span class="row-title">归档</span><span class="row-sub">保留关系，默认隐藏</span></span>
      </button>
      <button class="row" type="button" @click="confirmTrash = true">
        <span class="avatar gray" style="background: var(--danger-soft); color: var(--danger)"><Icon name="trash" :size="18" /></span>
        <span class="grow"><span class="row-title">移入回收站</span><span class="row-sub">不会删除真实网站账号</span></span>
      </button>
    </div>

    <Sheet v-if="showEdit" title="编辑账号" @close="showEdit = false">
      <div class="field"><label>账号名称</label><input v-model="editForm.label" class="input" /></div>
      <div class="field"><label>登录名</label><input v-model="editForm.username" class="input" /></div>
      <div class="field">
        <label>注册状态</label>
        <div class="chips">
          <button
            v-for="(label, key) in REGISTER_LABEL"
            :key="key"
            class="chip"
            :class="{ on: editForm.registerStatus === key }"
            type="button"
            @click="editForm.registerStatus = key"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div class="field">
        <label>使用状态</label>
        <select v-model="editForm.usageStatus" class="select">
          <option v-for="(label, key) in USAGE_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div class="field"><label>备注</label><textarea v-model="editForm.note" class="textarea" /></div>
      <template #footer>
        <button class="btn btn-block" type="button" @click="showEdit = false">取消</button>
        <button class="btn btn-block btn-primary" type="button" @click="saveEdit">保存</button>
      </template>
    </Sheet>

    <Sheet v-if="showLink" title="关联邮箱" subtitle="关联是独立记录，解除不会删除账号或邮箱" @close="showLink = false">
      <div class="field">
        <label>选择邮箱</label>
        <div v-if="store.liveEmails.length" class="chips">
          <button
            v-for="e in store.liveEmails"
            :key="e.id"
            class="chip"
            :class="{ on: linkForm.emailId === e.id }"
            type="button"
            @click="linkForm.emailId = e.id"
          >
            {{ e.address }}
          </button>
        </div>
        <p v-else class="hint">还没有邮箱，先去「关系」页新增一个。</p>
      </div>
      <div class="field">
        <label>用途</label>
        <div class="chips">
          <button
            v-for="(label, key) in RELATION_LABEL"
            :key="key"
            class="chip"
            :class="{ on: linkForm.kind === key }"
            type="button"
            @click="linkForm.kind = key"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <template #footer>
        <button class="btn btn-block" type="button" @click="showLink = false">取消</button>
        <button class="btn btn-block btn-primary" type="button" @click="doLink">建立关联</button>
      </template>
    </Sheet>

    <Sheet v-if="showSecret" title="登记安全资料" subtitle="加密后仅保存密文，云端与日志都拿不到明文" @close="showSecret = false">
      <div class="field">
        <label>类型</label>
        <div class="chips">
          <button
            v-for="(label, key) in SECRET_LABEL"
            :key="key"
            class="chip"
            :class="{ on: secretForm.kind === key }"
            type="button"
            @click="secretForm.kind = key"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div class="field"><label>标题</label><input v-model="secretForm.label" class="input" placeholder="例如 登录密码" /></div>
      <div class="field">
        <label>内容</label>
        <textarea v-model="secretForm.value" class="textarea mono" autocomplete="off" spellcheck="false" />
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <template #footer>
        <button class="btn btn-block" type="button" @click="showSecret = false">取消</button>
        <button class="btn btn-block btn-primary" type="button" @click="saveSecret">加密保存</button>
      </template>
    </Sheet>

    <ConfirmSheet
      v-if="confirmArchive"
      title="归档这个账号？"
      message="归档只影响显示，账号、邮箱关联与安全资料都会保留。"
      confirm-text="归档"
      @close="confirmArchive = false"
      @confirm="doArchive"
    />
    <ConfirmSheet
      v-if="confirmTrash"
      title="移入回收站？"
      :message="`「${account.label}」会被标记为删除，可在回收站恢复。Atlas 不会动真实网站上的账号。`"
      confirm-text="移入回收站"
      danger
      @close="confirmTrash = false"
      @confirm="doTrash"
    />
  </template>
</template>
