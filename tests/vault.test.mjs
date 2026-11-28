/**
 * 保险库加密单测：在 Node 里跑真实的 Argon2id + AES-256-GCM 路径。
 * 先执行 npm run test:crypto（内部用 esbuild 把 vault.ts 打成 ESM）。
 */
import { createVault, unlockVault, unlockWithRecoveryKey, lockVault, sealSecret, openSecret, isUnlocked } from '../.tmp/vault.mjs'

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`)
}

const pass = 'correct-horse-battery-staple'
const plaintext = 'p@ssw0rd-测试-🔐'

const { config, recoveryKey } = await createVault(pass)
check('创建保险库后处于解锁态', isUnlocked())
check('恢复密钥格式', /^[A-Z2-9]{6}(-[A-Z2-9]{6}){3}$/.test(recoveryKey), recoveryKey)

lockVault()
check('锁定后为锁定态', !isUnlocked())

let rejected = false
try {
  await unlockVault('wrong-password-123', config)
} catch {
  rejected = true
}
check('错误口令被拒绝', rejected && !isUnlocked())

await unlockVault(pass, config)
check('正确口令解锁', isUnlocked())

const secretId = 'sec_test_1'
const blob = await sealSecret(secretId, plaintext)
const item = { id: secretId, iv: blob.iv, ct: blob.ct }
check('密文往返一致', (await openSecret(item)) === plaintext)

lockVault()
await unlockWithRecoveryKey(recoveryKey.toLowerCase().replace(/-/g, ' '), config)
check('恢复密钥解锁（忽略大小写与分隔符）', isUnlocked())
check('恢复密钥解锁后可解密同一密文', (await openSecret(item)) === plaintext)

let tamperRejected = false
try {
  await openSecret({ id: 'sec_test_2', iv: blob.iv, ct: blob.ct })
} catch {
  tamperRejected = true
}
check('密文被挪用到别的条目会被拒绝（AAD 生效）', tamperRejected)

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} 通过`)
process.exit(failed ? 1 : 0)
