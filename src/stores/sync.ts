import { defineStore } from 'pinia'
import * as db from '../lib/db'
import { pullAll, pushAll, syncClient } from '../lib/sync'
import type { Account, ConflictRecord, Email, Relation, SecretItem, Software } from '../lib/models'
import { useAppStore } from './app'

type SyncState = 'idle' | 'syncing' | 'ok' | 'error'

interface Stored<T> {
  items: T[]
  table: db.EntityStore
  label: (row: T) => string
}

export const useSyncStore = defineStore('sync', {
  state: () => ({
    state: 'idle' as SyncState,
    message: '',
    userEmail: ''
  }),

  actions: {
    ensureClient() {
      const app = useAppStore()
      const url = app.settings.supabaseUrl.trim()
      const key = app.settings.supabaseKey.trim()
      if (!url || !key) throw new Error('还没有配置 Supabase URL 与 anon key')
      return syncClient(url, key)
    },

    async signIn(email: string, password: string) {
      const sb = this.ensureClient()
      const { data, error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message)
      this.userEmail = data.user?.email ?? email
      this.message = `已登录 ${this.userEmail}`
    },

    async signUp(email: string, password: string) {
      const sb = this.ensureClient()
      const { data, error } = await sb.auth.signUp({ email, password })
      if (error) throw new Error(error.message)
      this.message = data.session ? `已注册并登录 ${email}` : '注册成功，请到邮箱确认后再登录'
      this.userEmail = email
    },

    async signOut() {
      const sb = this.ensureClient()
      await sb.auth.signOut()
      this.userEmail = ''
      this.message = '已退出同步账号'
    },

    /**
     * 手动同步：先拉后推。
     * 冲突规则：远端更新更晚 → 覆盖本地；本地更晚且本地在上次同步后改过 → 记冲突，不静默覆盖。
     */
    async syncNow() {
      const app = useAppStore()
      const sb = this.ensureClient()
      const { data: sessionData } = await sb.auth.getSession()
      const userId = sessionData.session?.user.id
      if (!userId) throw new Error('请先登录同步账号')

      this.state = 'syncing'
      this.message = '正在同步…'
      try {
        const since = app.settings.lastSyncAt
        const pulled = await pullAll(sb, since)
        const conflicts: ConflictRecord[] = []

        const software: Stored<Software> = { items: pulled.software, table: 'software', label: (r) => r.name }
        const emails: Stored<Email> = { items: pulled.emails, table: 'emails', label: (r) => r.address }
        const accounts: Stored<Account> = { items: pulled.accounts, table: 'accounts', label: (r) => r.label }
        const relations: Stored<Relation> = { items: pulled.relations, table: 'relations', label: (r) => r.kind }
        const secrets: Stored<SecretItem> = { items: pulled.secrets, table: 'secrets', label: (r) => r.label }

        const apply = async <T extends { id: string; updatedAt: number }>(input: Stored<T>, local: T[]) => {
          for (const remote of input.items) {
            const existing = local.find((x) => x.id === remote.id)
            if (!existing) {
              local.push(remote)
              await db.putOne(input.table, remote)
              continue
            }
            if (remote.updatedAt > existing.updatedAt) {
              Object.assign(existing, remote)
              await db.putOne(input.table, existing)
            } else if (existing.updatedAt > remote.updatedAt && existing.updatedAt > since) {
              conflicts.push({
                id: `${input.table}:${remote.id}`,
                entity: input.table === 'accounts' ? 'account' : input.table === 'emails' ? 'email' : input.table === 'software' ? 'software' : 'secret',
                entityId: remote.id,
                title: input.label(remote),
                localUpdatedAt: existing.updatedAt,
                remoteUpdatedAt: remote.updatedAt,
                detectedAt: Date.now()
              })
            }
          }
        }

        await apply(software, app.software)
        await apply(emails, app.emails)
        await apply(accounts, app.accounts)
        await apply(relations, app.relations)
        await apply(secrets, app.secrets)

        const pushed = await pushAll(sb, userId, {
          software: app.software,
          accounts: app.accounts,
          emails: app.emails,
          relations: app.relations,
          secrets: app.secrets
        })

        app.conflicts = conflicts
        await db.setMeta('conflicts', conflicts)
        await app.saveSettings({ lastSyncAt: Date.now() })
        await app.record('sync.pull', 'sync', 'supabase', `拉取完成，上传 ${pushed} 条，冲突 ${conflicts.length} 条`)

        this.state = 'ok'
        this.message = `同步完成：上传 ${pushed} 条，冲突 ${conflicts.length} 条`
      } catch (e) {
        this.state = 'error'
        this.message = e instanceof Error ? e.message : '同步失败'
        throw e
      }
    }
  }
})
