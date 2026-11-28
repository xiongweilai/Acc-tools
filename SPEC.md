# Account Atlas 2.2 — 工程规范书（SPEC）

> 版本：2.2.0 · 生成日期：2026-11-29 · 状态：**Phase 1 已实现并通过端到端验证**
>
> 本文档可直接交给任意 AI 编程工具（Cursor / Claude Code / Codex）作为从零生成或继续迭代的依据。
> 代码实现位于本仓库根目录；本文只描述"必须长成什么样"，不描述"已经写完哪些文件"。

---

## 1. 项目定位与绝对约束

### 1.1 定位

Account Atlas 是**个人数字身份与账号资产管理中心**。它管理的是"我有哪些账号、它们挂在哪个软件上、用哪个邮箱注册、恢复资料在哪"，而不是"帮我在网站上登录"。

### 1.2 管理对象

```
软件 / 网站
    │
    └── 账号
          │
          └── 邮箱
```

实际为多对多：

- 一个软件可以拥有多个账号
- 一个账号可以关联多个邮箱
- 一个邮箱可以服务多个账号
- 关联关系（relation）独立于实体存在，解除关联不删除任何实体

### 1.3 产品边界（Hard Constraints，不可逾越）

| 不做 | 原因 |
|---|---|
| 真实网站注册 | 只做登记与引导，注册由用户自己完成 |
| 真实网站登录验证 | 不保存可登录会话，不做爬虫式校验 |
| 邮箱收件箱同步 | 不接 IMAP/SMTP，不读取邮件内容 |
| 密码自动填充 | 不做浏览器扩展；密码由用户点击复制 |
| 团队协作 / 多用户权限 | 单人产品，多租户会显著增加复杂度 |
| 邮件 / 短信 / 系统通知 | 待办只在应用内提醒 |
| 替代专业密码管理器 | 密码与自动填充交给系统或专业工具，Atlas 负责资产、关系、恢复、迁移 |

### 1.4 硬性技术约束

1. **离线优先**：断网必须能完成全部本地操作，同步失败不得丢数据。
2. **云端零知识**：密码、恢复码、令牌的明文与保险库口令**永不**上云；云端只存密文。
3. **普通资产与保险库分离**：敏感内容不进普通搜索索引、不进操作日志。
4. **可迁移**：导出格式自带版本号，导入必须做完整性检查，数据不能被单一平台锁死。
5. **不静默覆盖**：导入、同步遇到冲突必须让用户看到并选择。
6. **删除有层级**：正常 → 归档 → 回收站 → 永久删除；永久删除必须二次确认并说明影响。

---

## 2. 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | Vue 3 + Vite + TypeScript | 单页应用，移动端优先 |
| 路由 | vue-router（hash 模式） | Cloudflare Pages 零配置，无需重写规则 |
| 状态 | Pinia | 单一 app store + 单一 sync store |
| 本地存储 | IndexedDB（原生封装，无 ORM） | 7 个 object store：software / accounts / emails / relations / secrets / audit / meta |
| 密钥派生 | Argon2id（`@noble/hashes`） | 19 MiB / t=2 / p=1，纯 JS，无 WASM 兼容问题 |
| 加密 | AES-256-GCM（Web Crypto） | 每条密文独立 IV，AAD 绑定条目 id |
| 前端托管 | Cloudflare Pages | 静态托管 + 免费额度 |
| 后端 | Supabase（ap-southeast-1） | Auth / Edge Functions / Storage / RLS |
| 数据库 | PostgreSQL 15 | 关系型模型，见 `supabase/schema.sql` |
| 同步 | 记录级增量同步 | 以 `updated_at`（毫秒时间戳）为游标 |

**不引入**：重型后端、自建 VPS、自建数据库、实时 WebSocket 同步。

---

## 3. 数据模型

### 3.1 实体

```ts
type ID = string
type RegisterStatus = 'created' | 'pending' | 'unsure'   // 注册状态
type UsageStatus = 'active' | 'paused' | 'banned' | 'retired'  // 使用状态
type RelationKind = 'register' | 'login' | 'recovery' | 'notify' | 'bind'
type SecretKind = 'password' | 'recovery' | 'token' | 'note'

interface BaseEntity {
  id: ID
  createdAt: number          // 毫秒时间戳
  updatedAt: number          // 同步游标
  archivedAt: number | null  // 归档时间
  deletedAt: number | null   // 软删除时间（回收站）
  version: number            // 记录版本，每次写入 +1
}

interface Software extends BaseEntity {
  name: string
  homepage: string
  registerUrl: string
  intro: string
  category: string
  securityNote: string
  steps: string[]
  tags: string[]
}

interface Account extends BaseEntity {
  softwareId: ID
  label: string              // 账号名称，如「主账号」
  username: string           // 登录名
  registerStatus: RegisterStatus
  usageStatus: UsageStatus
  note: string
  tags: string[]
}

interface Email extends BaseEntity {
  address: string
  provider: string
  note: string
  tags: string[]
}

/** 关系独立存储：解除关联只删关系，不删实体 */
interface Relation {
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

/** 敏感资料：只有密文，没有明文字段 */
interface SecretItem {
  id: ID
  ownerType: 'account' | 'email' | 'software' | 'other'
  ownerId: ID | null
  label: string
  kind: SecretKind
  iv: string                 // base64，12 字节
  ct: string                 // base64，AES-256-GCM 密文（含 tag）
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

/** 本地操作审计：只记录"发生了什么"，绝不记录敏感内容 */
interface AuditEntry {
  id: ID
  at: number
  action: string             // 如 'account.create'
  targetType: string
  targetId: string
  summary: string            // 面向人的摘要，不含密码
}
```

### 3.2 关键规则

1. **注册状态与使用状态分离**：不得合并为一个字段。`pending` 表示"软件知道了，账号还没注册"。
2. **关系是多对多**：UI 上表现为"账号详情里挂邮箱"，但存储必须是独立 `Relation` 记录，带 `kind`（注册/登录/恢复/通知/绑定）。
3. **敏感资料不参与普通查询**：`SecretItem` 只能通过保险库解锁后读取；普通搜索、列表、日志都不能触碰 `iv/ct` 之外的任何明文。
4. **删除不级联**：删除软件不会删除它的账号；删除账号不会删除邮箱和其他账号。只清理"挂在该实体上的关系元数据"。

### 3.3 索引建议

- `accounts(softwareId)`、`relations(fromId)`、`relations(toId)`
- 搜索在内存中做（1k~5k 条规模），不建全文索引

---

## 4. 保险库与加密设计

### 4.1 密钥层级

```
用户口令 ──Argon2id(salt_pass)──► KEK_pass ──AES-GCM unwrap──► 主密钥 MK(32B)
恢复密钥 ──Argon2id(salt_rec) ──► KEK_rec  ──AES-GCM unwrap──► 主密钥 MK
                                                              │
                                      条目密文 ◄──AES-256-GCM(MK, iv, AAD=secret:<id>)
```

- **MK 随机生成**，只在解锁后的内存中存在；修改口令只重新包裹 MK，历史密文无需重加密。
- **恢复密钥**是第二把 KEK，创建保险库时一次性展示（24 字符、4 组，去掉 0/O/1/I 易混淆字符）。
- **校验器**：用 MK 加密固定字符串 `account-atlas|vault|v1`，解锁时解密比对，避免"错误口令也返回成功"。
- **AAD 绑定条目 id**：密文被挪到别的条目上会解密失败。

### 4.2 参数

| 参数 | 值 | 理由 |
|---|---|---|
| 算法 | Argon2id | 抗 GPU/ASIC 内存硬 |
| m | 19456 KiB | OWASP 推荐下限，移动端可接受 |
| t | 2 | 与 m 搭配 |
| p | 1 | 浏览器单线程友好 |
| 盐 | 16 字节随机 | 独立于恢复密钥盐 |
| AES | 256-GCM，12 字节 IV | 每条密文独立 IV，禁止复用 |

### 4.3 明文出现的位置（唯一清单）

1. 解锁后在内存中的 MK
2. 用户点击"复制"时短暂进入剪贴板（30 秒后自动清空）
3. 输入框中的录入内容

除此之外任何地方出现明文，都是缺陷。

### 4.4 已知取舍

- 剪贴板清空依赖页面存活；页面被关掉后无法清空。
- 忘记口令且丢失恢复密钥 = 数据永久不可解，**这是设计选择，不提供后门**。
- 浏览器扩展、系统键盘记录不在威胁模型内。

---

## 5. 生命周期

```
正常 ──► 归档 ──► 回收站 ──► 永久删除
         │          │
         └─ 恢复 ◄──┘
```

| 状态 | 字段 | 行为 |
|---|---|---|
| 正常 | 无标记 | 出现在列表、搜索、待办统计中 |
| 归档 | `archivedAt != null` | 默认隐藏；关系保留；不出现在普通搜索 |
| 回收站 | `deletedAt != null` | 允许恢复；恢复前检查关联对象 |
| 永久删除 | 记录物理删除 | 二次确认、展示影响、不连带删除其他实体 |

**文案必须写清**：删除 Atlas 中的账号记录，不会删除真实网站账号。

---

## 6. 待办与搜索

### 6.1 待办（全部派生，不落库）

| 类型 | 触发条件 | 严重度 |
|---|---|---|
| `register` | `registerStatus === 'pending'` | warn |
| `link-email` | 账号没有任何 register/login/recovery 关系 | info |
| `add-secret` | 已注册账号没有 password 类型的密文 | info |
| `review` | `updatedAt` 超过 180 天 | info |
| `conflict` | 存在未处理的同步冲突 | warn |

规则：

- **不虚构任务**：没有真实数据状态就没有待办。
- **不能靠点按钮完成**：完成只能由状态变化触发（例如补上邮箱关联）。
- **忽略 ≠ 修改**：忽略只写 `ignoredTodos`，原始资产不变。
- **同一对象同一原因合并**：todo id = `kind:entityId`。

### 6.2 搜索

- 范围：软件、账号、邮箱（安全条目只返回"存在"与标题，不含内容）
- 敏感内容**永不**进入索引
- 搜索只负责定位；编辑、删除、关联必须进详情页
- 归档对象默认不出现在普通搜索结果

---

## 7. 同步（记录级）

### 7.1 数据流

```
用户操作 → Pinia action → IndexedDB 立即落盘（离线可用）
                              │
                              ▼
                    手动触发「立即同步」
                              │
              ┌───────────────┴───────────────┐
              ▼                               ▼
   pull: updated_at > lastSyncAt      push: upsert(user_id, id)
              │                               │
              └──────────► 冲突检测 ◄─────────┘
                              │
                    写 conflicts（不静默覆盖）
```

### 7.2 规则

- 同步**手动触发**（本版本不做后台实时同步）
- 云端不可用时，本地数据必须完好，错误只体现在状态栏
- 每条记录带 `updated_at` 与 `version`；软删除通过 `deleted_at` 传播
- 冲突判定：远端与本地都有该 id，且双方都在上次同步之后修改过 → 记冲突，等用户选择
- 普通资产与保险库密文**分开同步**（secrets 表独立）

### 7.3 冲突处理（UI 要求）

冲突要出现在待办里，点进去能看到"本地版本更新时间 / 远端版本更新时间"，提供三选一：保留本地、保留远端、另存为副本。

---

## 8. 备份、导入、导出

### 8.1 导出

```jsonc
{
  "format": "account-atlas-backup",
  "version": 2,
  "exportedAt": 1730000000000,
  "vaultIncluded": true,
  "data": { "software": [], "accounts": [], "emails": [], "relations": [], "secrets": [] }
}
```

密码以密文导出；没有原口令/恢复密钥时，密文不可解。

### 8.2 导入流程（顺序不可颠倒）

```
选择文件 → 校验 format/version → 校验数据段完整性
        → 指纹去重检查 → 关联关系检查 → 冲突检查
        → 展示预览（数量、重复数）→ 用户确认 → 写入
```

禁止：静默覆盖、未检查直接导入、未经确认修改现有数据。

### 8.3 指纹

记录指纹 = 业务字段的稳定序列化 + FNV-1a 哈希，忽略 `id/createdAt/updatedAt/version`：

| 实体 | 指纹字段 |
|---|---|
| software | name, homepage, registerUrl, category |
| account | softwareId, label, username |
| email | address |
| relation | fromType, fromId, toType, toId, kind |

**整条记录所有指纹字段完全一致才算重复**，其余情况生成新 id 导入，不覆盖。

---

## 9. 界面与交互规格

### 9.1 全局

- 移动端优先；`max-width: 720px` 居中，桌面端呈现为窄栏
- Apple 风格：系统字体、16px 圆角卡片、细分隔线、无重阴影
- 底部导航 5 项：首页 / 软件 / 关系 / 待办 / 我的；待办带数量角标
- 关键操作使用底部弹层（Sheet）；破坏性操作使用确认弹层（Confirm）
- 所有列表页只负责浏览与定位；管理操作在详情页完成

### 9.2 页面

| 页面 | 必须包含 |
|---|---|
| 首页 | 问候语、4 个统计、3 个快捷入口、待办前 3 条、最近变更 |
| 软件 | 搜索、列表（账号数/分类）、新增（模板或手动） |
| 软件详情 | 简介、官网/注册入口、安全建议、注册步骤、账号列表、新增账号、归档/回收站 |
| 账号详情 | 登录名、注册状态、使用状态、备注、关联邮箱（可解除）、安全资料（复制/登记）、生命周期 |
| 关系 | 邮箱列表（关联数）、关联记录流、新增邮箱、邮箱下的账号（可解除） |
| 待办 | 按严重度分组、跳转目标、忽略 |
| 我的 | 显示名、保险库入口与自动锁定、导出/导入、回收站、同步配置、操作日志、关于 |
| 保险库 | 创建（口令+确认）、解锁（口令/恢复密钥）、恢复密钥一次性展示、密文列表、改口令、轮换恢复密钥 |

### 9.3 异常与边界

- 保险库未创建：账号详情的"安全资料"区显示引导，不显示错误
- 保险库锁定：显示"解锁后才能读取或登记"
- 剪贴板不可用：提示"当前浏览器不支持"
- 导入文件非法：明确提示是哪一段不合法
- 空态：每个列表都有文案，不允许空白页

---

## 10. 分步构建与上线

### Phase 1（已完成）— 本地可用

1. 脚手架：Vue3 + Vite + TS + 路由 + Pinia + 设计系统
2. 数据层：IndexedDB + 仓储 + 指纹
3. 保险库：Argon2id + AES-GCM + 恢复密钥
4. 页面：首页 / 软件 / 账号 / 关系 / 待办 / 我的 / 保险库
5. 验收：`npm run build` 通过；加密单元测试 9/9；浏览器端到端 13/13

### Phase 2 — 云端同步

1. 在 Supabase 新建项目（ap-southeast-1），执行 `supabase/schema.sql`
2. 我的页填入 Project URL + anon key，注册并登录
3. 点"立即同步"，验证：两台设备各建一条 → 拉取可见 → 同时改同一条 → 出现冲突
4. 验收：断网时本地可写；恢复网络后同步不丢数据

### Phase 3 — 部署与体验

```bash
# 构建
npm run build

# 部署到 Cloudflare Pages（首次需登录 wrangler）
npx wrangler pages deploy dist --project-name account-atlas

# 本地预览生产构建
npm run preview
```

- PWA（`vite-plugin-pwa`）作为可选增强：加 manifest 与 service worker，支持"添加到主屏幕"
- 自定义域名与 Supabase 的 Redirect URLs 需要同步配置

---

## 11. 验收清单

- [ ] `npm run build` 零报错
- [ ] 断网可新增软件/账号/邮箱、可建保险库、可登记与复制密码
- [ ] 刷新页面后数据仍在（IndexedDB 持久化）
- [ ] 错误口令无法解锁；正确口令可解锁；恢复密钥可解锁
- [ ] 密文被复制到别的条目 id 上解密失败（AAD 生效）
- [ ] 归档对象不出现在列表；回收站可恢复；永久删除需二次确认
- [ ] 待办随状态变化自动增减；忽略不修改数据
- [ ] 导出的备份可被同一版本导入，重复记录被跳过
- [ ] 未配置 Supabase 时，同步区域只提示、不阻塞任何本地功能

---

## 12. 给执行方 AI 的提示词（可直接粘贴）

```text
你在维护 Account Atlas 2.2（Vue3 + Vite + TS + Pinia + IndexedDB + Supabase）。
先读 SPEC.md 与 supabase/schema.sql，再读 src/lib 下的 models/db/crypto/vault/signature 与 src/stores。
约束：
1. 不得让敏感明文离开「内存 / 输入框 / 30 秒剪贴板」这三处。
2. 不得新增与产品边界冲突的功能（自动填充、收件箱同步、团队权限、通知）。
3. 不得静默覆盖导入与同步冲突。
4. 任何数据写入必须同时更新 updatedAt 与 version，并落 IndexedDB。
5. 改完必须 npm run build 通过，并说明如何在浏览器里复现验证。
输出：先给改动清单与影响面，再给代码，最后给验收步骤。
```

---

## 13. 已知限制（本版本）

1. 同步模块已实现但**尚未在真实 Supabase 项目上跑通**，Phase 2 需要实测校准。
2. 未包含 PWA / Service Worker，离线依赖浏览器缓存策略（Vite 构建产物可被缓存，但首次访问需联网）。
3. 冲突解决 UI 目前只把冲突列进待办，逐条选择保留哪一版的交互留待 Phase 2 完成。
4. 密码强度检测、重复密码检测未实现（属于后续增强，不在 2.2 范围）。
5. 无多语言；文案为简体中文。
