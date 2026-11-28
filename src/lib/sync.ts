import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Account, Email, Relation, SecretItem, Software } from './models'

export type DbRow = Record<string, unknown>

/** 同步用 Supabase 客户端（浏览器端，使用 anon key + RLS） */
export function syncClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
}

export interface SyncPayload {
  software: Software[]
  accounts: Account[]
  emails: Email[]
  relations: Relation[]
  secrets: SecretItem[]
}

/* ------------------------- 行映射 ------------------------- */

export function softwareToRow(s: Software, userId: string): DbRow {
  return {
    user_id: userId,
    id: s.id,
    name: s.name,
    homepage: s.homepage,
    register_url: s.registerUrl,
    intro: s.intro,
    category: s.category,
    security_note: s.securityNote,
    steps: s.steps,
    tags: s.tags,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    archived_at: s.archivedAt,
    deleted_at: s.deletedAt,
    version: s.version
  }
}

export function rowToSoftware(r: DbRow): Software {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    homepage: String(r.homepage ?? ''),
    registerUrl: String(r.register_url ?? ''),
    intro: String(r.intro ?? ''),
    category: String(r.category ?? ''),
    securityNote: String(r.security_note ?? ''),
    steps: (r.steps as string[]) ?? [],
    tags: (r.tags as string[]) ?? [],
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
    archivedAt: r.archived_at ? Number(r.archived_at) : null,
    deletedAt: r.deleted_at ? Number(r.deleted_at) : null,
    version: Number(r.version ?? 1)
  }
}

export function accountToRow(a: Account, userId: string): DbRow {
  return {
    user_id: userId,
    id: a.id,
    software_id: a.softwareId,
    label: a.label,
    username: a.username,
    register_status: a.registerStatus,
    usage_status: a.usageStatus,
    note: a.note,
    tags: a.tags,
    created_at: a.createdAt,
    updated_at: a.updatedAt,
    archived_at: a.archivedAt,
    deleted_at: a.deletedAt,
    version: a.version
  }
}

export function rowToAccount(r: DbRow): Account {
  return {
    id: String(r.id),
    softwareId: String(r.software_id),
    label: String(r.label ?? ''),
    username: String(r.username ?? ''),
    registerStatus: (r.register_status as Account['registerStatus']) ?? 'unsure',
    usageStatus: (r.usage_status as Account['usageStatus']) ?? 'active',
    note: String(r.note ?? ''),
    tags: (r.tags as string[]) ?? [],
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
    archivedAt: r.archived_at ? Number(r.archived_at) : null,
    deletedAt: r.deleted_at ? Number(r.deleted_at) : null,
    version: Number(r.version ?? 1)
  }
}

export function emailToRow(e: Email, userId: string): DbRow {
  return {
    user_id: userId,
    id: e.id,
    address: e.address,
    provider: e.provider,
    note: e.note,
    tags: e.tags,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
    archived_at: e.archivedAt,
    deleted_at: e.deletedAt,
    version: e.version
  }
}

export function rowToEmail(r: DbRow): Email {
  return {
    id: String(r.id),
    address: String(r.address ?? ''),
    provider: String(r.provider ?? ''),
    note: String(r.note ?? ''),
    tags: (r.tags as string[]) ?? [],
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
    archivedAt: r.archived_at ? Number(r.archived_at) : null,
    deletedAt: r.deleted_at ? Number(r.deleted_at) : null,
    version: Number(r.version ?? 1)
  }
}

export function relationToRow(r: Relation, userId: string): DbRow {
  return {
    user_id: userId,
    id: r.id,
    from_type: r.fromType,
    from_id: r.fromId,
    to_type: r.toType,
    to_id: r.toId,
    kind: r.kind,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    deleted_at: r.deletedAt
  }
}

export function rowToRelation(r: DbRow): Relation {
  return {
    id: String(r.id),
    fromType: (r.from_type as Relation['fromType']) ?? 'account',
    fromId: String(r.from_id),
    toType: (r.to_type as Relation['toType']) ?? 'email',
    toId: String(r.to_id),
    kind: (r.kind as Relation['kind']) ?? 'login',
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
    deletedAt: r.deleted_at ? Number(r.deleted_at) : null
  }
}

export function secretToRow(s: SecretItem, userId: string): DbRow {
  return {
    user_id: userId,
    id: s.id,
    owner_type: s.ownerType,
    owner_id: s.ownerId,
    label: s.label,
    kind: s.kind,
    iv: s.iv,
    ct: s.ct,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    deleted_at: s.deletedAt
  }
}

export function rowToSecret(r: DbRow): SecretItem {
  return {
    id: String(r.id),
    ownerType: (r.owner_type as SecretItem['ownerType']) ?? 'other',
    ownerId: r.owner_id ? String(r.owner_id) : null,
    label: String(r.label ?? ''),
    kind: (r.kind as SecretItem['kind']) ?? 'note',
    iv: String(r.iv ?? ''),
    ct: String(r.ct ?? ''),
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
    deletedAt: r.deleted_at ? Number(r.deleted_at) : null
  }
}

/* ------------------------- 推送 / 拉取 ------------------------- */

async function upsertRows(sb: SupabaseClient, table: string, rows: DbRow[]): Promise<void> {
  if (!rows.length) return
  const { error } = await sb.from(table).upsert(rows, { onConflict: 'user_id,id' })
  if (error) throw new Error(`${table} 上传失败：${error.message}`)
}

async function pullRows(sb: SupabaseClient, table: string, since: number): Promise<DbRow[]> {
  const { data, error } = await sb.from(table).select('*').gt('updated_at', since).limit(2000)
  if (error) throw new Error(`${table} 拉取失败：${error.message}`)
  return (data ?? []) as DbRow[]
}

export async function pushAll(sb: SupabaseClient, userId: string, payload: SyncPayload): Promise<number> {
  let count = 0
  const groups: [string, DbRow[]][] = [
    ['software', payload.software.map((r) => softwareToRow(r, userId))],
    ['emails', payload.emails.map((r) => emailToRow(r, userId))],
    ['accounts', payload.accounts.map((r) => accountToRow(r, userId))],
    ['relations', payload.relations.map((r) => relationToRow(r, userId))],
    ['secrets', payload.secrets.map((r) => secretToRow(r, userId))]
  ]
  for (const [table, rows] of groups) {
    await upsertRows(sb, table, rows)
    count += rows.length
  }
  return count
}

export async function pullAll(sb: SupabaseClient, since: number): Promise<SyncPayload> {
  const [software, emails, accounts, relations, secrets] = await Promise.all([
    pullRows(sb, 'software', since),
    pullRows(sb, 'emails', since),
    pullRows(sb, 'accounts', since),
    pullRows(sb, 'relations', since),
    pullRows(sb, 'secrets', since)
  ])
  return {
    software: software.map(rowToSoftware),
    emails: emails.map(rowToEmail),
    accounts: accounts.map(rowToAccount),
    relations: relations.map(rowToRelation),
    secrets: secrets.map(rowToSecret)
  }
}
