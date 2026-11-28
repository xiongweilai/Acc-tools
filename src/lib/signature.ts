/** 生成 id 与稳定指纹（用于导入去重判断） */

export function uid(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint8Array(8))
  let s = ''
  for (const b of rand) s += b.toString(16).padStart(2, '0')
  return `${prefix}_${Date.now().toString(36)}${s}`
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
}

/** FNV-1a 32bit，够用且无依赖 */
function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * 记录指纹：只取业务字段（忽略 id / 时间戳 / 版本）。
 * 规则来自需求：整条记录所有指纹字段完全一致才算重复。
 */
export function fingerprint(input: Record<string, unknown>, fields: string[]): string {
  const picked: Record<string, unknown> = {}
  for (const f of fields) picked[f] = input[f] ?? null
  return fnv1a(stableStringify(picked))
}

export const FINGERPRINT_FIELDS = {
  software: ['name', 'homepage', 'registerUrl', 'category'],
  account: ['softwareId', 'label', 'username'],
  email: ['address'],
  relation: ['fromType', 'fromId', 'toType', 'toId', 'kind']
} as const
