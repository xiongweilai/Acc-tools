import type { CipherBlob, SecretItem, VaultConfig } from './models'
import {
  decodeText,
  decryptBytes,
  deriveAesKey,
  encodeText,
  encryptBytes,
  fromBase64,
  importAesKey,
  newRecoveryKey,
  normalizeRecoveryKey,
  randomBytes,
  toBase64,
  DEFAULT_KDF
} from './crypto'

const VERIFIER_TEXT = 'account-atlas|vault|v1'
const AAD = 'account-atlas-v1'

let masterKey: CryptoKey | null = null
let masterRaw: Uint8Array | null = null

export function isUnlocked(): boolean {
  return masterKey !== null
}

function assertUnlocked(): CryptoKey {
  if (!masterKey) throw new Error('保险库未解锁')
  return masterKey
}

/** 创建保险库：返回配置与一次性展示的恢复密钥 */
export async function createVault(passphrase: string): Promise<{ config: VaultConfig; recoveryKey: string }> {
  if (passphrase.length < 8) throw new Error('安全口令至少 8 位')

  const raw = randomBytes(32)
  const key = await importAesKey(raw)
  const salt = randomBytes(16)
  const recoverySalt = randomBytes(16)
  const recoveryKey = newRecoveryKey()

  const kekPass = await deriveAesKey(passphrase, salt, DEFAULT_KDF)
  const kekRecovery = await deriveAesKey(normalizeRecoveryKey(recoveryKey), recoverySalt, DEFAULT_KDF)

  const config: VaultConfig = {
    version: 1,
    createdAt: Date.now(),
    kdf: DEFAULT_KDF,
    salt: toBase64(salt),
    recoverySalt: toBase64(recoverySalt),
    wrapPass: await encryptBytes(kekPass, raw),
    wrapRecovery: await encryptBytes(kekRecovery, raw),
    verifier: await encryptBytes(key, encodeText(VERIFIER_TEXT), AAD)
  }

  masterKey = key
  masterRaw = raw
  return { config, recoveryKey }
}

async function verifyAndMount(raw: Uint8Array, config: VaultConfig): Promise<void> {
  const key = await importAesKey(raw)
  const text = decodeText(await decryptBytes(key, config.verifier, AAD))
  if (text !== VERIFIER_TEXT) throw new Error('保险库校验失败')
  masterKey = key
  masterRaw = raw
}

export async function unlockVault(passphrase: string, config: VaultConfig): Promise<void> {
  const kek = await deriveAesKey(passphrase, fromBase64(config.salt), config.kdf)
  const raw = await decryptBytes(kek, config.wrapPass)
  await verifyAndMount(raw, config)
}

export async function unlockWithRecoveryKey(recoveryKey: string, config: VaultConfig): Promise<void> {
  const kek = await deriveAesKey(normalizeRecoveryKey(recoveryKey), fromBase64(config.recoverySalt), config.kdf)
  const raw = await decryptBytes(kek, config.wrapRecovery)
  await verifyAndMount(raw, config)
}

/** 修改口令：重新包裹主密钥，历史密文无需重加密 */
export async function changePassphrase(oldPassphrase: string, newPassphrase: string, config: VaultConfig): Promise<VaultConfig> {
  if (newPassphrase.length < 8) throw new Error('新安全口令至少 8 位')
  const oldKek = await deriveAesKey(oldPassphrase, fromBase64(config.salt), config.kdf)
  const raw = await decryptBytes(oldKek, config.wrapPass)
  await verifyAndMount(raw, config)

  const salt = randomBytes(16)
  const kekPass = await deriveAesKey(newPassphrase, salt, config.kdf)
  return { ...config, salt: toBase64(salt), wrapPass: await encryptBytes(kekPass, raw) }
}

/** 重新生成恢复密钥（旧恢复密钥立即失效） */
export async function rotateRecoveryKey(config: VaultConfig): Promise<{ config: VaultConfig; recoveryKey: string }> {
  const raw = masterRaw
  if (!raw) throw new Error('保险库未解锁')
  const recoverySalt = randomBytes(16)
  const recoveryKey = newRecoveryKey()
  const kek = await deriveAesKey(normalizeRecoveryKey(recoveryKey), recoverySalt, config.kdf)
  return {
    config: { ...config, recoverySalt: toBase64(recoverySalt), wrapRecovery: await encryptBytes(kek, raw) },
    recoveryKey
  }
}

export function lockVault(): void {
  masterKey = null
  masterRaw = null
}

/** 加密一条敏感资料；AAD 绑定条目 id，防止密文被挪用到别的条目 */
export async function sealSecret(secretId: string, plaintext: string): Promise<CipherBlob> {
  return encryptBytes(assertUnlocked(), encodeText(plaintext), `secret:${secretId}`)
}

export async function openSecret(secret: SecretItem): Promise<string> {
  const bytes = await decryptBytes(assertUnlocked(), { iv: secret.iv, ct: secret.ct }, `secret:${secret.id}`)
  return decodeText(bytes)
}
