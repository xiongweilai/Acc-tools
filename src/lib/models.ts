export type ID = string

export type RegisterStatus = 'created' | 'pending' | 'unsure'
export type UsageStatus = 'active' | 'paused' | 'banned' | 'retired'
export type RelationKind = 'register' | 'login' | 'recovery' | 'notify' | 'bind'
export type EntityType = 'software' | 'account' | 'email'
export type SecretKind = 'password' | 'recovery' | 'token' | 'note'
export type SecretOwnerType = 'account' | 'email' | 'software' | 'other'

export interface BaseEntity {
  id: ID
  createdAt: number
  updatedAt: number
  archivedAt: number | null
  deletedAt: number | null
  version: number
}

export interface Software extends BaseEntity {
  name: string
  homepage: string
  registerUrl: string
  intro: string
  category: string
  securityNote: string
  steps: string[]
  tags: string[]
}

export interface Account extends BaseEntity {
  softwareId: ID
  label: string
  username: string
  registerStatus: RegisterStatus
  usageStatus: UsageStatus
  note: string
  tags: string[]
}

export interface Email extends BaseEntity {
  address: string
  provider: string
  note: string
  tags: string[]
}

export interface Relation {
  id: ID
  fromType: 'account' | 'email'
  fromId: ID
  toType: 'account' | 'email'
  toId: ID
  kind: RelationKind
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface SecretItem {
  id: ID
  ownerType: SecretOwnerType
  ownerId: ID | null
  label: string
  kind: SecretKind
  iv: string
  ct: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface AuditEntry {
  id: ID
  at: number
  action: string
  targetType: string
  targetId: string
  summary: string
}

export type TodoKind = 'register' | 'link-email' | 'add-secret' | 'review' | 'conflict'

export interface Todo {
  id: string
  kind: TodoKind
  title: string
  detail: string
  targetType: 'software' | 'account' | 'email' | 'secret' | 'sync'
  targetId: ID
  severity: 'info' | 'warn'
}

export interface VaultKdf {
  m: number
  t: number
  p: number
}

export interface CipherBlob {
  iv: string
  ct: string
}

export interface VaultConfig {
  version: 1
  createdAt: number
  kdf: VaultKdf
  salt: string
  recoverySalt: string
  wrapPass: CipherBlob
  wrapRecovery: CipherBlob
  verifier: CipherBlob
}

export interface Settings {
  displayName: string
  supabaseUrl: string
  supabaseKey: string
  lastSyncAt: number
  autoLockMinutes: number
}

export interface ConflictRecord {
  id: string
  entity: EntityType | 'secret'
  entityId: ID
  title: string
  localUpdatedAt: number
  remoteUpdatedAt: number
  detectedAt: number
}

export interface BackupFile {
  format: 'account-atlas-backup'
  version: 2
  exportedAt: number
  vaultIncluded: boolean
  data: {
    software: Software[]
    accounts: Account[]
    emails: Email[]
    relations: Relation[]
    secrets: SecretItem[]
  }
}

export interface ImportPreview {
  file: BackupFile
  counts: { software: number; accounts: number; emails: number; relations: number; secrets: number }
  duplicates: { software: number; accounts: number; emails: number; relations: number }
  vaultIncluded: boolean
}

export const REGISTER_LABEL: Record<RegisterStatus, string> = {
  created: '已创建',
  pending: '未创建',
  unsure: '暂不确定'
}

export const USAGE_LABEL: Record<UsageStatus, string> = {
  active: '正常使用',
  paused: '已停用',
  banned: '被封禁',
  retired: '已弃用'
}

export const RELATION_LABEL: Record<RelationKind, string> = {
  register: '注册',
  login: '登录',
  recovery: '恢复',
  notify: '通知',
  bind: '绑定'
}

export const SECRET_LABEL: Record<SecretKind, string> = {
  password: '密码',
  recovery: '恢复码',
  token: '令牌',
  note: '私密备注'
}

export const SECRET_OWNER_LABEL: Record<SecretOwnerType, string> = {
  account: '账号',
  email: '邮箱',
  software: '软件',
  other: '其他'
}
