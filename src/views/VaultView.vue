<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import ConfirmSheet from '../components/ConfirmSheet.vue'
import { useAppStore } from '../stores/app'
import { SECRET_LABEL, SECRET_OWNER_LABEL, type SecretItem, type SecretKind } from '../lib/models'
import { copyWithClear } from '../lib/clipboard'
import { timeAgo } from '../lib/format'

const store = useAppStore()
const router = useRouter()

const mode = ref<'pass' | 'recovery'>('pass')
const pass = ref('')
const confirmPass = ref('')
const recoveryInput = ref('')
const error = ref('')
const busy = ref(false)

const showAdd = ref(false)
const showPass = ref(false)
const confirmDeleteId = ref('')
const form = ref({ kind: 'note' as SecretKind, label: '', value: '' })
const passForm = ref({ old: '', next: '' })

const secrets = computed(() => [...store.liveSecrets].sort((a, b) => b.updatedAt - a.updatedAt))

function describeOwner(s: SecretItem): string {
  if (s.ownerType === 'account') return store.accountById(s.ownerId ?? '')?.label ?? SECRET_OWNER_LABEL.account
  if (s.ownerType === 'email') return store.emailById(s.ownerId ?? '')?.address ?? SECRET_OWNER_LABEL.email
  if (s.ownerType === 'software') return store.softwareById(s.ownerId ?? '')?.name ?? SECRET_OWNER_LABEL.software
  return SECRET_OWNER_LABEL.other
}

async function create() {
  error.value = ''
  if (pass.value.length < 8) {
    error.value = '安全口令至少 8 位'
    return
  }
  if (pass.value !== confirmPass.value) {
    error.value = '两次输入的口令不一致'
    return
  }
  busy.value = true
  try {
    await store.setupVault(pass.value)
    pass.value = ''
    confirmPass.value = ''
    store.notify('保险库已创建')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '创建失败'
  } finally {
    busy.value = false
  }
}

async function unlock() {
  error.value = ''
  busy.value = true
  try {
    if (mode.value === 'pass') await store.unlockVault(pass.value)
    else await store.unlockWithRecovery(recoveryInput.value)
    pass.value = ''
    recoveryInput.value = ''
    store.notify('保险库已解锁')
  } catch {
    error.value = '口令或恢复密钥不正确'
  } finally {
    busy.value = false
  }
}

async function saveSecret() {
  error.value = ''
  try {
    await store.addSecret('other', null, form.value.kind, form.value.label, form.value.value)
    showAdd.value = false
    form.value = { kind: 'note', label: '', value: '' }
    store.notify('已加密保存')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}

async function copySecret(s: SecretItem) {
  try {
    const value = await store.revealSecret(s.id)
    await copyWithClear(value, 30)
    store.notify('已复制，30 秒后自动清空')
  } catch (e) {
    store.notify(e instanceof Error ? e.message : '复制失败')
  }
}

async function changePass() {
  error.value = ''
  try {
    await store.changePassphrase(passForm.value.old, passForm.value.next)
    showPass.value = false
    passForm.value = { old: '', next: '' }
    store.notify('口令已更新')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '修改失败'
  }
}

async function doDelete() {
  await store.removeSecret(confirmDeleteId.value)
  confirmDeleteId.value = ''
  store.notify('已删除')
}

async function regenerate() {
  const key = await store.rotateRecovery()
  store.notify('已生成新的恢复密钥')
  void key
}
</script>

<template>
  <header class="page-head">
    <button class="btn-icon" type="button" aria-label="返回" @click="router.back()"><Icon name="back" :size="20" /></button>
    <div class="grow">
      <h1 class="title-lg" style="font-size: 24px">保险库</h1>
      <p class="sub">
        {{ !store.vaultConfig ? '尚未创建' : store.vaultUnlocked ? '已解锁' : '已锁定' }} · {{ secrets.length }} 条密文
      </p>
    </div>
  </header>

  <!-- 创建 -->
  <div v-if="!store.vaultConfig" class="card card-pad">
    <p class="sub" style="margin: 0 0 14px">
      保险库使用独立安全口令。口令不会上传，忘记口令或用恢复密钥就只能靠备份重建，没有找回后门。
    </p>
    <div class="field">
      <label>安全口令（至少 8 位）</label>
      <input v-model="pass" class="input" type="password" autocomplete="new-password" />
    </div>
    <div class="field">
      <label>再输入一次</label>
      <input v-model="confirmPass" class="input" type="password" autocomplete="new-password" />
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <button class="btn btn-block btn-primary" type="button" :disabled="busy" @click="create">
      {{ busy ? '正在派生密钥…' : '创建保险库' }}
    </button>
  </div>

  <!-- 恢复密钥展示 -->
  <div v-else-if="store.justCreatedRecoveryKey" class="card card-pad">
    <p class="sub" style="margin: 0 0 10px">这是你的恢复密钥，只显示这一次。请抄写或存进离线位置。</p>
    <div class="card card-pad" style="box-shadow: none; background: #1d1d1f; color: #fff; text-align: center">
      <div class="mono" style="font-size: 17px; letter-spacing: 0.12em">{{ store.justCreatedRecoveryKey }}</div>
    </div>
    <div style="display: flex; gap: 10px; margin-top: 12px">
      <button class="btn btn-block" type="button" @click="copyWithClear(store.justCreatedRecoveryKey, 0)">复制</button>
      <button class="btn btn-block btn-primary" type="button" @click="store.justCreatedRecoveryKey = ''">我已保存</button>
    </div>
  </div>

  <!-- 解锁 -->
  <template v-else-if="!store.vaultUnlocked">
    <div class="card card-pad">
      <div class="chips" style="margin-bottom: 14px">
        <button class="chip" :class="{ on: mode === 'pass' }" type="button" @click="mode = 'pass'">安全口令</button>
        <button class="chip" :class="{ on: mode === 'recovery' }" type="button" @click="mode = 'recovery'">恢复密钥</button>
      </div>
      <div v-if="mode === 'pass'" class="field">
        <label>安全口令</label>
        <input v-model="pass" class="input" type="password" autocomplete="current-password" @keyup.enter="unlock" />
      </div>
      <div v-else class="field">
        <label>恢复密钥</label>
        <input v-model="recoveryInput" class="input mono" placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX" @keyup.enter="unlock" />
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-block btn-primary" type="button" :disabled="busy" @click="unlock">
        {{ busy ? '正在解锁…' : '解锁' }}
      </button>
    </div>
  </template>

  <!-- 已解锁 -->
  <template v-else>
    <div class="card card-pad" style="display: flex; gap: 10px; align-items: center">
      <span class="badge ok">已解锁</span>
      <span class="muted" style="flex: 1">{{ store.settings.autoLockMinutes }} 分钟无操作自动锁定</span>
      <button class="btn-sm btn" type="button" @click="store.lockVault()">锁定</button>
    </div>

    <div class="section">
      <span>全部密文</span>
      <span class="link" @click="showAdd = true">新增</span>
    </div>
    <div v-if="secrets.length" class="list">
      <div v-for="s in secrets" :key="s.id" class="row row-static">
        <span class="avatar gray"><Icon name="key" :size="17" /></span>
        <span class="grow">
          <span class="row-title">{{ s.label }}</span>
          <span class="row-sub">{{ SECRET_LABEL[s.kind] }} · {{ describeOwner(s) }} · {{ timeAgo(s.updatedAt) }}</span>
        </span>
        <button class="btn-icon" type="button" aria-label="复制" @click="copySecret(s)"><Icon name="copy" :size="17" /></button>
        <button class="btn-icon" type="button" aria-label="删除" @click="confirmDeleteId = s.id"><Icon name="trash" :size="17" /></button>
      </div>
    </div>
    <div v-else class="list">
      <div class="empty"><b>保险库是空的</b>在账号详情页登记密码后会自动出现在这里</div>
    </div>

    <div class="section">安全设置</div>
    <div class="list">
      <button class="row" type="button" @click="showPass = true">
        <span class="avatar gray"><Icon name="lock" :size="18" /></span>
        <span class="grow"><span class="row-title">修改安全口令</span><span class="row-sub">只需重新包裹主密钥，无需重加密历史密文</span></span>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </button>
      <button class="row" type="button" @click="regenerate">
        <span class="avatar gray"><Icon name="key" :size="18" /></span>
        <span class="grow"><span class="row-title">重新生成恢复密钥</span><span class="row-sub">旧恢复密钥立即失效</span></span>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </button>
    </div>
  </template>

  <Sheet v-if="showAdd" title="新增密文" subtitle="明文只在解锁后的内存中出现" @close="showAdd = false">
    <div class="field">
      <label>类型</label>
      <div class="chips">
        <button v-for="(label, key) in SECRET_LABEL" :key="key" class="chip" :class="{ on: form.kind === key }" type="button" @click="form.kind = key">
          {{ label }}
        </button>
      </div>
    </div>
    <div class="field"><label>标题</label><input v-model="form.label" class="input" placeholder="例如 备用邮箱密码" /></div>
    <div class="field"><label>内容</label><textarea v-model="form.value" class="textarea mono" autocomplete="off" spellcheck="false" /></div>
    <p v-if="error" class="error">{{ error }}</p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="showAdd = false">取消</button>
      <button class="btn btn-block btn-primary" type="button" @click="saveSecret">加密保存</button>
    </template>
  </Sheet>

  <Sheet v-if="showPass" title="修改安全口令" @close="showPass = false">
    <div class="field"><label>当前口令</label><input v-model="passForm.old" class="input" type="password" autocomplete="current-password" /></div>
    <div class="field"><label>新口令（至少 8 位）</label><input v-model="passForm.next" class="input" type="password" autocomplete="new-password" /></div>
    <p v-if="error" class="error">{{ error }}</p>
    <template #footer>
      <button class="btn btn-block" type="button" @click="showPass = false">取消</button>
      <button class="btn btn-block btn-primary" type="button" @click="changePass">保存</button>
    </template>
  </Sheet>

  <ConfirmSheet
    v-if="confirmDeleteId"
    title="删除这条密文？"
    message="删除后只能从备份恢复，且需要原安全口令或恢复密钥。"
    confirm-text="删除"
    danger
    @close="confirmDeleteId = ''"
    @confirm="doDelete"
  />
</template>
