import { defineStore } from 'pinia'
import type {
  Account,
  AuditEntry,
  BackupFile,
  ConflictRecord,
  Email,
  ImportPreview,
  Relation,
  RelationKind,
  SecretItem,
  SecretKind,
  SecretOwnerType,
  Settings,
  Software,
  Todo,
  TodoKind,
  VaultConfig
} from '../lib/models'
import { SECRET_LABEL } from '../lib/models'
import * as db from '../lib/db'
import { FINGERPRINT_FIELDS, fingerprint, uid } from '../lib/signature'
import * as vault from '../lib/vault'

const ts = () => Date.now()
const DAY = 86_400_000

const DEFAULT_SETTINGS: Settings = {
  displayName: '',
  supabaseUrl: '',
  supabaseKey: '',
  lastSyncAt: 0,
  autoLockMinutes: 15
}

export type SyncState = 'idle' | 'syncing' | 'ok' | 'error'

export const useAppStore = defineStore('app', {
  state: () => ({
    ready: false,
    software: [] as Software[],
    accounts: [] as Account[],
    emails: [] as Email[],
    relations: [] as Relation[],
    secrets: [] as SecretItem[],
    audit: [] as AuditEntry[],
    vaultConfig: null as VaultConfig | null,
    vaultUnlocked: false,
    justCreatedRecoveryKey: '' as string,
    settings: { ...DEFAULT_SETTINGS } as Settings,
    ignoredTodos: [] as string[],
    conflicts: [] as ConflictRecord[],
    syncState: 'idle' as SyncState,
    syncMessage: '',
    toast: '' as string
  }),

  getters: {
    liveSoftware: (s) => s.software.filter((x) => !x.deletedAt && !x.archivedAt),
    liveAccounts: (s) => s.accounts.filter((x) => !x.deletedAt && !x.archivedAt),
    liveEmails: (s) => s.emails.filter((x) => !x.deletedAt && !x.archivedAt),
    liveRelations: (s) => s.relations.filter((x) => !x.deletedAt),
    liveSecrets: (s) => s.secrets.filter((x) => !x.deletedAt),

    trashed(): { type: 'software' | 'account' | 'email'; row: Software | Account | Email }[] {
      const out: { type: 'software' | 'account' | 'email'; row: Software | Account | Email }[] = []
      for (const r of this.software) if (r.deletedAt) out.push({ type: 'software', row: r })
      for (const r of this.accounts) if (r.deletedAt) out.push({ type: 'account', row: r })
      for (const r of this.emails) if (r.deletedAt) out.push({ type: 'email', row: r })
      return out.sort((a, b) => (b.row.deletedAt ?? 0) - (a.row.deletedAt ?? 0))
    },

    stats(): { software: number; accounts: number; emails: number; relations: number; secrets: number } {
      return {
        software: this.liveSoftware.length,
        accounts: this.liveAccounts.length,
        emails: this.liveEmails.length,
        relations: this.liveRelations.length,
        secrets: this.liveSecrets.length
      }
    },

    /** 待办全部由真实数据状态派生，不存储、不虚构 */
    todos(): Todo[] {
      const out: Todo[] = []
      const push = (t: Todo) => {
        if (!this.ignoredTodos.includes(t.id)) out.push(t)
      }

      for (const a of this.liveAccounts) {
        const sw = this.software.find((s) => s.id === a.softwareId)
        const name = sw?.name ?? '未知软件'
        if (a.registerStatus === 'pending') {
          push({
            id: `register:${a.id}`,
            kind: 'register',
            title: `为「${name}」完成注册`,
            detail: '登记时标记为未创建，注册完成后回来更新状态',
            targetType: 'account',
            targetId: a.id,
            severity: 'warn'
          })
        }
        const emailLinks = this.liveRelations.filter(
          (r) => r.kind !== 'notify' && ((r.fromType === 'account' && r.fromId === a.id) || (r.toType === 'account' && r.toId === a.id))
        )
        if (emailLinks.length === 0) {
          push({
            id: `link-email:${a.id}`,
            kind: 'link-email',
            title: `为「${a.label || a.username || name}」关联邮箱`,
            detail: '没有可用邮箱，后续找回会很麻烦',
            targetType: 'account',
            targetId: a.id,
            severity: 'info'
          })
        }
        const hasPassword = this.liveSecrets.some((s) => s.ownerType === 'account' && s.ownerId === a.id && s.kind === 'password')
        if (!hasPassword && a.registerStatus === 'created') {
          push({
            id: `add-secret:${a.id}`,
            kind: 'add-secret',
            title: `为「${a.label || a.username || name}」登记密码`,
            detail: '密码存在保险库中，云端只保存密文',
            targetType: 'account',
            targetId: a.id,
            severity: 'info'
          })
        }
        if (ts() - a.updatedAt > 180 * DAY) {
          push({
            id: `review:${a.id}`,
            kind: 'review',
            title: `复核「${a.label || a.username || name}」`,
            detail: '超过 180 天没有更新，确认账号是否仍在使用',
            targetType: 'account',
            targetId: a.id,
            severity: 'info'
          })
        }
      }

      for (const c of this.conflicts) {
        push({
          id: `conflict:${c.id}`,
          kind: 'conflict',
          title: `同步冲突：${c.title}`,
          detail: '两端都修改了同一条记录，需要你选择保留哪一份',
          targetType: 'sync',
          targetId: c.id,
          severity: 'warn'
        })
      }

      const order: Record<TodoKind, number> = { conflict: 0, register: 1, 'link-email': 2, 'add-secret': 3, review: 4 }
      return out.sort((a, b) => order[a.kind] - order[b.kind])
    },

    recentAudit: (s) => s.audit.slice(0, 6)
  },

  actions: {
    async init() {
      const [software, accounts, emails, relations, secrets, audit] = await Promise.all([
        db.getAll<Software>('software'),
        db.getAll<Account>('accounts'),
        db.getAll<Email>('emails'),
        db.getAll<Relation>('relations'),
        db.getAll<SecretItem>('secrets'),
        db.getAll<AuditEntry>('audit')
      ])
      this.software = software.sort((a, b) => b.updatedAt - a.updatedAt)
      this.accounts = accounts.sort((a, b) => b.updatedAt - a.updatedAt)
      this.emails = emails.sort((a, b) => b.updatedAt - a.updatedAt)
      this.relations = relations
      this.secrets = secrets.sort((a, b) => b.updatedAt - a.updatedAt)
      this.audit = audit.sort((a, b) => b.at - a.at).slice(0, 500)

      this.vaultConfig = (await db.getMeta<VaultConfig>('vault')) ?? null
      this.settings = { ...DEFAULT_SETTINGS, ...((await db.getMeta<Settings>('settings')) ?? {}) }
      this.ignoredTodos = (await db.getMeta<string[]>('ignoredTodos')) ?? []
      this.conflicts = (await db.getMeta<ConflictRecord[]>('conflicts')) ?? []
      this.ready = true
    },

    /* ---------------- 审计 ---------------- */

    async record(action: string, targetType: string, targetId: string, summary: string) {
      const entry: AuditEntry = { id: uid('aud'), at: ts(), action, targetType, targetId, summary }
      this.audit.unshift(entry)
      if (this.audit.length > 500) this.audit.length = 500
      await db.putOne('audit', entry)
    },

    notify(message: string) {
      this.toast = message
      window.setTimeout(() => {
        if (this.toast === message) this.toast = ''
      }, 2400)
    },

    /* ---------------- 软件 ---------------- */

    async addSoftware(input: Partial<Software>): Promise<Software> {
      const t = ts()
      const row: Software = {
        id: uid('sw'),
        createdAt: t,
        updatedAt: t,
        archivedAt: null,
        deletedAt: null,
        version: 1,
        name: (input.name ?? '').trim(),
        homepage: input.homepage ?? '',
        registerUrl: input.registerUrl ?? input.homepage ?? '',
        intro: input.intro ?? '',
        category: input.category ?? '',
        securityNote: input.securityNote ?? '',
        steps: input.steps ?? [],
        tags: input.tags ?? []
      }
      if (!row.name) throw new Error('软件名称不能为空')
      await db.putOne('software', row)
      this.software.unshift(row)
      await this.record('software.create', 'software', row.id, `新增软件 ${row.name}`)
      return row
    },

    async updateSoftware(id: string, patch: Partial<Software>) {
      const row = this.software.find((x) => x.id === id)
      if (!row) return
      Object.assign(row, patch, { updatedAt: ts(), version: row.version + 1 })
      await db.putOne('software', row)
      await this.record('software.update', 'software', id, `更新软件 ${row.name}`)
    },

    async addAccount(softwareId: string, input: Partial<Account>): Promise<Account> {
      const t = ts()
      const row: Account = {
        id: uid('acc'),
        createdAt: t,
        updatedAt: t,
        archivedAt: null,
        deletedAt: null,
        version: 1,
        softwareId,
        label: (input.label ?? '').trim(),
        username: input.username ?? '',
        registerStatus: input.registerStatus ?? 'unsure',
        usageStatus: input.usageStatus ?? 'active',
        note: input.note ?? '',
        tags: input.tags ?? []
      }
      if (!row.label) throw new Error('账号名称不能为空')
      await db.putOne('accounts', row)
      this.accounts.unshift(row)
      await this.record('account.create', 'account', row.id, `新增账号 ${row.label}`)
      return row
    },

    async updateAccount(id: string, patch: Partial<Account>) {
      const row = this.accounts.find((x) => x.id === id)
      if (!row) return
      Object.assign(row, patch, { updatedAt: ts(), version: row.version + 1 })
      await db.putOne('accounts', row)
    },

    /* ---------------- 邮箱 ---------------- */

    async addEmail(input: Partial<Email>): Promise<Email> {
      const address = (input.address ?? '').trim()
      if (!address) throw new Error('邮箱地址不能为空')
      const dup = this.liveEmails.find((e) => e.address.toLowerCase() === address.toLowerCase())
      if (dup) throw new Error('该邮箱已存在')
      const t = ts()
      const row: Email = {
        id: uid('mail'),
        createdAt: t,
        updatedAt: t,
        archivedAt: null,
        deletedAt: null,
        version: 1,
        address,
        provider: input.provider ?? address.split('@')[1] ?? '',
        note: input.note ?? '',
        tags: input.tags ?? []
      }
      await db.putOne('emails', row)
      this.emails.unshift(row)
      await this.record('email.create', 'email', row.id, `新增邮箱 ${row.address}`)
      return row
    },

    async updateEmail(id: string, patch: Partial<Email>) {
      const row = this.emails.find((x) => x.id === id)
      if (!row) return
      Object.assign(row, patch, { updatedAt: ts(), version: row.version + 1 })
      await db.putOne('emails', row)
    },

    /* ---------------- 关系 ---------------- */

    async link(fromType: 'account' | 'email', fromId: string, toType: 'account' | 'email', toId: string, kind: RelationKind): Promise<Relation> {
      const exists = this.liveRelations.find(
        (r) => r.fromType === fromType && r.fromId === fromId && r.toType === toType && r.toId === toId && r.kind === kind
      )
      if (exists) return exists
      const t = ts()
      const row: Relation = { id: uid('rel'), fromType, fromId, toType, toId, kind, createdAt: t, updatedAt: t, deletedAt: null }
      await db.putOne('relations', row)
      this.relations.push(row)
      await this.record('relation.link', 'relation', row.id, `建立${kind}关系`)
      return row
    },

    async unlink(relationId: string) {
      const row = this.relations.find((r) => r.id === relationId)
      if (!row) return
      row.deletedAt = ts()
      await db.putOne('relations', row)
      await this.record('relation.unlink', 'relation', relationId, '解除关联')
    },

    /* ---------------- 生命周期 ---------------- */

    privateRow(type: 'software' | 'account' | 'email', id: string): Software | Account | Email | undefined {
      if (type === 'software') return this.software.find((x) => x.id === id)
      if (type === 'account') return this.accounts.find((x) => x.id === id)
      return this.emails.find((x) => x.id === id)
    },

    async archive(type: 'software' | 'account' | 'email', id: string) {
      const row = this.privateRow(type, id)
      if (!row) return
      row.archivedAt = ts()
      row.updatedAt = row.archivedAt
      await db.putOne(type === 'software' ? 'software' : type === 'account' ? 'accounts' : 'emails', row)
      await this.record(`${type}.archive`, type, id, '归档')
    },

    async restore(type: 'software' | 'account' | 'email', id: string) {
      const row = this.privateRow(type, id)
      if (!row) return
      row.archivedAt = null
      row.deletedAt = null
      row.updatedAt = ts()
      await db.putOne(type === 'software' ? 'software' : type === 'account' ? 'accounts' : 'emails', row)
      await this.record(`${type}.restore`, type, id, '恢复')
    },

    async moveToTrash(type: 'software' | 'account' | 'email', id: string) {
      const row = this.privateRow(type, id)
      if (!row) return
      row.deletedAt = ts()
      row.updatedAt = row.deletedAt
      await db.putOne(type === 'software' ? 'software' : type === 'account' ? 'accounts' : 'emails', row)
      await this.record(`${type}.trash`, type, id, '移入回收站')
    },

    /** 永久删除：只删这一条记录与它的关联关系，不连带删除其他实体 */
    async purge(type: 'software' | 'account' | 'email', id: string) {
      const storeName = type === 'software' ? 'software' : type === 'account' ? 'accounts' : 'emails'
      const list = type === 'software' ? this.software : type === 'account' ? this.accounts : this.emails
      const idx = (list as { id: string }[]).findIndex((x) => x.id === id)
      if (idx >= 0) (list as { id: string }[]).splice(idx, 1)
      await db.deleteOne(storeName, id)
      for (const r of this.relations.filter((r) => (r.fromId === id && r.fromType === type) || (r.toId === id && r.toType === type))) {
        r.deletedAt = ts()
        await db.putOne('relations', r)
      }
      await this.record(`${type}.purge`, type, id, '永久删除')
    },

    /* ---------------- 保险库 ---------------- */

    async setupVault(passphrase: string): Promise<string> {
      const { config, recoveryKey } = await vault.createVault(passphrase)
      this.vaultConfig = config
      this.vaultUnlocked = true
      this.justCreatedRecoveryKey = recoveryKey
      await db.setMeta('vault', config)
      await this.record('vault.create', 'vault', 'main', '创建保险库')
      return recoveryKey
    },

    async unlockVault(passphrase: string) {
      if (!this.vaultConfig) throw new Error('尚未创建保险库')
      await vault.unlockVault(passphrase, this.vaultConfig)
      this.vaultUnlocked = true
      await this.record('vault.unlock', 'vault', 'main', '解锁保险库')
    },

    async unlockWithRecovery(recoveryKey: string) {
      if (!this.vaultConfig) throw new Error('尚未创建保险库')
      await vault.unlockWithRecoveryKey(recoveryKey, this.vaultConfig)
      this.vaultUnlocked = true
      await this.record('vault.unlock', 'vault', 'main', '使用恢复密钥解锁')
    },

    lockVault() {
      vault.lockVault()
      this.vaultUnlocked = false
    },

    async changePassphrase(oldPass: string, newPass: string) {
      if (!this.vaultConfig) throw new Error('尚未创建保险库')
      const config = await vault.changePassphrase(oldPass, newPass, this.vaultConfig)
      this.vaultConfig = config
      await db.setMeta('vault', config)
      await this.record('vault.passphrase', 'vault', 'main', '修改安全口令')
    },

    async rotateRecovery() {
      if (!this.vaultConfig) throw new Error('尚未创建保险库')
      const { config, recoveryKey } = await vault.rotateRecoveryKey(this.vaultConfig)
      this.vaultConfig = config
      this.justCreatedRecoveryKey = recoveryKey
      await db.setMeta('vault', config)
      return recoveryKey
    },

    async addSecret(ownerType: SecretOwnerType, ownerId: string | null, kind: SecretKind, label: string, value: string): Promise<SecretItem> {
      if (!vault.isUnlocked()) throw new Error('请先解锁保险库')
      if (!value) throw new Error('内容不能为空')
      const id = uid('sec')
      const blob = await vault.sealSecret(id, value)
      const t = ts()
      const row: SecretItem = {
        id,
        ownerType,
        ownerId,
        label: label.trim() || SECRET_LABEL[kind],
        kind,
        iv: blob.iv,
        ct: blob.ct,
        createdAt: t,
        updatedAt: t,
        deletedAt: null
      }
      await db.putOne('secrets', row)
      this.secrets.unshift(row)
      await this.record('secret.create', 'secret', id, `登记${SECRET_LABEL[kind]}（内容不写入日志）`)
      return row
    },

    async revealSecret(id: string): Promise<string> {
      const row = this.secrets.find((s) => s.id === id)
      if (!row) throw new Error('条目不存在')
      return vault.openSecret(row)
    },

    async removeSecret(id: string) {
      const row = this.secrets.find((s) => s.id === id)
      if (!row) return
      row.deletedAt = ts()
      await db.putOne('secrets', row)
      await this.record('secret.delete', 'secret', id, '删除安全条目')
    },

    /* ---------------- 查询辅助 ---------------- */

    softwareById(id: string) {
      return this.software.find((x) => x.id === id)
    },

    accountById(id: string) {
      return this.accounts.find((x) => x.id === id)
    },

    emailById(id: string) {
      return this.emails.find((x) => x.id === id)
    },

    accountsOfSoftware(id: string) {
      return this.liveAccounts.filter((a) => a.softwareId === id)
    },

    relationsOf(type: 'account' | 'email', id: string) {
      return this.liveRelations.filter((r) => (r.fromType === type && r.fromId === id) || (r.toType === type && r.toId === id))
    },

    emailsOfAccount(id: string) {
      const out: { email: Email; kind: RelationKind; relationId: string }[] = []
      for (const r of this.relationsOf('account', id)) {
        const otherType = r.fromType === 'account' ? r.toType : r.fromType
        const otherId = r.fromType === 'account' ? r.toId : r.fromId
        if (otherType !== 'email') continue
        const email = this.emailById(otherId)
        if (email) out.push({ email, kind: r.kind, relationId: r.id })
      }
      return out
    },

    accountsOfEmail(id: string) {
      const out: { account: Account; kind: RelationKind; relationId: string }[] = []
      for (const r of this.relationsOf('email', id)) {
        const otherType = r.fromType === 'email' ? r.toType : r.fromType
        const otherId = r.fromType === 'email' ? r.toId : r.fromId
        if (otherType !== 'account') continue
        const account = this.accountById(otherId)
        if (account) out.push({ account, kind: r.kind, relationId: r.id })
      }
      return out
    },

    secretsOf(ownerType: SecretOwnerType, ownerId: string) {
      return this.liveSecrets.filter((s) => s.ownerType === ownerType && s.ownerId === ownerId)
    },

    search(query: string) {
      const q = query.trim().toLowerCase()
      if (!q) return { software: [] as Software[], accounts: [] as Account[], emails: [] as Email[] }
      return {
        software: this.liveSoftware.filter((s) => [s.name, s.intro, s.homepage, s.category, ...s.tags].join(' ').toLowerCase().includes(q)),
        accounts: this.liveAccounts.filter((a) => [a.label, a.username, a.note, ...a.tags].join(' ').toLowerCase().includes(q)),
        emails: this.liveEmails.filter((e) => [e.address, e.provider, e.note].join(' ').toLowerCase().includes(q))
      }
    },

    async ignoreTodo(id: string) {
      if (!this.ignoredTodos.includes(id)) this.ignoredTodos.push(id)
      await db.setMeta('ignoredTodos', [...this.ignoredTodos])
    },

    /* ---------------- 设置 ---------------- */

    async saveSettings(patch: Partial<Settings>) {
      this.settings = { ...this.settings, ...patch }
      await db.setMeta('settings', this.settings)
    },

    /* ---------------- 备份 ---------------- */

    buildBackup(): BackupFile {
      return {
        format: 'account-atlas-backup',
        version: 2,
        exportedAt: ts(),
        vaultIncluded: this.secrets.length > 0,
        data: {
          software: this.software,
          accounts: this.accounts,
          emails: this.emails,
          relations: this.relations,
          secrets: this.secrets
        }
      }
    },

    exportBackupFile(): void {
      const backup = this.buildBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      a.href = url
      a.download = `account-atlas-backup-${stamp}.json`
      a.click()
      URL.revokeObjectURL(url)
    },

    prepareImport(text: string): ImportPreview {
      let parsed: BackupFile
      try {
        parsed = JSON.parse(text) as BackupFile
      } catch {
        throw new Error('文件不是合法的 JSON')
      }
      if (parsed.format !== 'account-atlas-backup') throw new Error('不是 Account Atlas 备份文件')
      if (parsed.version !== 2) throw new Error(`备份版本 ${String(parsed.version)} 不受支持（当前支持 2）`)
      const data = parsed.data
      if (!data || !Array.isArray(data.software) || !Array.isArray(data.accounts) || !Array.isArray(data.emails)) {
        throw new Error('备份文件缺少必要数据段')
      }

      const dupSoftware = data.software.filter((s) =>
        this.liveSoftware.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.software]) === fingerprint(s as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.software]))
      ).length
      const dupEmails = data.emails.filter((e) =>
        this.liveEmails.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.email]) === fingerprint(e as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.email]))
      ).length
      const dupAccounts = data.accounts.filter((a) =>
        this.liveAccounts.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.account]) === fingerprint(a as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.account]))
      ).length

      return {
        file: parsed,
        counts: {
          software: data.software.length,
          accounts: data.accounts.length,
          emails: data.emails.length,
          relations: data.relations?.length ?? 0,
          secrets: data.secrets?.length ?? 0
        },
        duplicates: { software: dupSoftware, accounts: dupAccounts, emails: dupEmails, relations: 0 },
        vaultIncluded: data.secrets?.length > 0
      }
    },

    /** 导入：为冲突记录生成新 id，重复指纹跳过，关系按映射重连 */
    async applyImport(preview: ImportPreview): Promise<{ added: number; skipped: number }> {
      const data = preview.file.data
      const map = new Map<string, string>()
      let added = 0
      let skipped = 0

      for (const s of data.software) {
        const fp = fingerprint(s as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.software])
        if (this.software.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.software]) === fp)) {
          skipped++
          continue
        }
        const id = uid('sw')
        map.set(s.id, id)
        const row: Software = { ...s, id, version: 1, updatedAt: ts() }
        await db.putOne('software', row)
        this.software.unshift(row)
        added++
      }

      for (const e of data.emails) {
        const fp = fingerprint(e as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.email])
        if (this.emails.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.email]) === fp)) {
          skipped++
          continue
        }
        const id = uid('mail')
        map.set(e.id, id)
        const row: Email = { ...e, id, version: 1, updatedAt: ts() }
        await db.putOne('emails', row)
        this.emails.unshift(row)
        added++
      }

      for (const a of data.accounts) {
        const softwareId = map.get(a.softwareId) ?? a.softwareId
        const mapped: Account = { ...a, softwareId }
        const fp = fingerprint(mapped as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.account])
        if (this.accounts.some((x) => fingerprint(x as unknown as Record<string, unknown>, [...FINGERPRINT_FIELDS.account]) === fp)) {
          skipped++
          continue
        }
        const id = uid('acc')
        map.set(a.id, id)
        const row: Account = { ...mapped, id, version: 1, updatedAt: ts() }
        await db.putOne('accounts', row)
        this.accounts.unshift(row)
        added++
      }

      for (const r of data.relations ?? []) {
        const fromId = map.get(r.fromId)
        const toId = map.get(r.toId)
        if (!fromId || !toId) continue
        const mapped: Relation = { ...r, id: uid('rel'), fromId, toId, deletedAt: null, updatedAt: ts() }
        await db.putOne('relations', mapped)
        this.relations.push(mapped)
        added++
      }

      for (const s of data.secrets ?? []) {
        const ownerId = s.ownerId ? (map.get(s.ownerId) ?? s.ownerId) : null
        await db.putOne('secrets', { ...s, id: uid('sec'), ownerId, updatedAt: ts() })
      }

      await this.record('data.import', 'backup', 'file', `导入完成：新增 ${added} 条，跳过重复 ${skipped} 条`)
      return { added, skipped }
    }
  }
})
