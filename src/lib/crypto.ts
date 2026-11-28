import { argon2id } from '@noble/hashes/argon2'
import type { CipherBlob, VaultKdf } from './models'

/** OWASP 推荐的最低档 Argon2id 参数：19 MiB / 2 轮 / 1 并行 */
export const DEFAULT_KDF: VaultKdf = { m: 19456, t: 2, p: 1 }

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

export function fromBase64(s: string): Uint8Array {
  const raw = atob(s)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n)
  crypto.getRandomValues(out)
  return out
}

export function encodeText(s: string): Uint8Array {
  return encoder.encode(s)
}

export function decodeText(b: Uint8Array): string {
  return decoder.decode(b)
}

/** 用口令 + 盐派生 AES-256 密钥（Argon2id，WASM 之外的纯 JS 实现） */
export async function deriveAesKey(secret: string, salt: Uint8Array, kdf: VaultKdf = DEFAULT_KDF): Promise<CryptoKey> {
  const raw = argon2id(encoder.encode(secret), salt, { m: kdf.m, t: kdf.t, p: kdf.p, dkLen: 32 })
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

export async function importAesKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

/**
 * 注意：additionalData 必须"不存在"，而不是显式传 undefined。
 * Chromium 的 WebCrypto 会把 undefined 当作非法 BufferSource 直接抛错（Node 则放行）。
 */
function gcmParams(iv: Uint8Array, aad?: string): AesGcmParams {
  const params: AesGcmParams = { name: 'AES-GCM', iv }
  if (aad !== undefined) params.additionalData = encoder.encode(aad)
  return params
}

export async function encryptBytes(key: CryptoKey, plain: Uint8Array, aad?: string): Promise<CipherBlob> {
  const iv = randomBytes(12)
  const buf = await crypto.subtle.encrypt(gcmParams(iv, aad), key, plain)
  return { iv: toBase64(iv), ct: toBase64(new Uint8Array(buf)) }
}

export async function decryptBytes(key: CryptoKey, blob: CipherBlob, aad?: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.decrypt(gcmParams(fromBase64(blob.iv), aad), key, fromBase64(blob.ct))
  return new Uint8Array(buf)
}

/** 恢复密钥：24 字符、4 组，去掉易混淆字符（0/O/1/I） */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function newRecoveryKey(): string {
  const bytes = randomBytes(24)
  let out = ''
  for (let i = 0; i < 24; i++) {
    if (i > 0 && i % 6 === 0) out += '-'
    out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]
  }
  return out
}

export function normalizeRecoveryKey(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
}
