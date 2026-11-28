# Account Atlas 3 — SPEC v1.1（设计定稿）

> 生成日期：2026-11-29
> 状态：**设计定稿，未进入编码。**
> 依据：`docs/` 下 38 份设计文档 + 10 项决议（见 §11）
> 命名：全项目统一为 **Account Atlas 3**（历史文档中的 "2.2" 字样一律视为笔误）

---

## 1. 产品定位

**Account Atlas：个人数字身份与应用关系管理中心。**

一句话：管的是"哪个邮箱注册了哪个软件、这个账号怎么登录、绑了什么、丢了怎么救"，不是密码仓库。

### 三种能力

| 能力 | 内容 |
|---|---|
| 创建 | 帮用户找到官方网站、理解注册流程、跟进注册进度 |
| 管理 | 邮箱、软件、账号及三者之间的多对多关系 |
| 保护 | 安全配置、恢复资料、加密保险库、备份 |

### 明确不做

真实网站注册、网站登录验证、邮件收件箱同步、密码自动填充、团队协作、邮件/短信/系统通知、作为密码管理器替代品。

---

## 2. 信息架构与导航

### 底部导航（5 个，一级）

```
首页 · 邮箱 · 软件 · 保险库 · 设置
```

| 二级功能 | 入口 |
|---|---|
| 关联中心 | 首页卡片 |
| 待办 | 首页顶部提醒区 → 全部待办 |
| 全局搜索 | 首页顶部搜索框 |
| 数据管理 / 导入 | 设置 → 数据管理 |
| 标签管理 | 设置 → 标签 |
| 操作日志 | 设置 → 安全审计 |
| 回收站 | 设置 → 数据管理 → 回收站 |

### 首页（决议 5B）

大圆角卡片导航 + 概览 + 待办提醒 + 最近使用，**不做 3D 网络**。

3D 网络只出现在**邮箱档案**页（决议 10B，Canvas 2D 伪 3D）。

### 核心页面清单

1. 首次启动（欢迎 / 口令设置）
2. 首页
3. 邮箱总览 → 邮箱档案（含数字网络）
4. 软件总览 → 软件详情 → 账号档案（四步登记）
5. 关联中心
6. 安全保险库（解锁 / 条目 / 设置）
7. 待办中心
8. 数据管理（导入 / 导出 / 备份 / 迁移）
9. 标签管理、回收站、操作日志、设置

---

## 3. 状态模型（决议 6A：双维度）

### 3.1 注册登记状态（5 态，作用于"账号"）

| 值 | 中文 | 含义 |
|---|---|---|
| `not_planned` | 未计划 | 暂无注册需求 |
| `pending` | 待创建 | 已决定注册，未开始 |
| `in_progress` | 注册中 | 正在官网注册 |
| `created` | 已创建 | 注册完成，资料未完善 |
| `completed` | 已完善 | 资料与安全信息齐全 |

### 3.2 账号使用状态（4 态，独立于登记状态）

| 值 | 中文 | 含义 |
|---|---|---|
| `active` | 正常 | 正常使用 |
| `paused` | 暂停 | 暂时不用 |
| `invalid` | 失效 | 账号已失效 |
| `archived` | 已归档 | 不进入默认列表 |

> 两个维度独立存储，禁止合并成一个字段。归档是使用状态的一种，同时写 `archived_at`。

### 3.3 邮箱状态（双维度）

- 真实性：`unverified` 未验证 / `user_confirmed` 用户确认 / `verified` 已验证 / `invalid` 无效
- 使用状态：`active` 正常 / `paused` 暂停 / `disabled` 已停用

### 3.4 安全配置三态（关键）

所有安全字段必须区分：`enabled` 已开启 / `disabled` 未开启 / **`unknown` 未知**（默认值）。

**禁止把"未填写"当作"未配置"。**

---

## 4. 数据模型

### 4.1 用户私有表（全部启用 RLS）

```sql
-- 用户资料
profiles(id uuid pk = auth.uid, display_name text, avatar_url text,
         created_at bigint, updated_at bigint)

-- 邮箱
emails(id uuid pk, user_id uuid, address text, provider text,
       purpose text[],                      -- AI/开发/日常（多用途）
       phone_id uuid,                        -- 注册手机号引用
       recovery_email_address text,          -- 恢复邮箱（可指向另一个 emails 行）
       verification_status text,             -- unverified/user_confirmed/verified/invalid
       usage_status text,                    -- active/paused/disabled
       twofa_status text,                    -- enabled/disabled/unknown
       backup_code_saved boolean,
       note text, created_at bigint, updated_at bigint, version int,
       archived_at bigint, deleted_at bigint)

-- 手机号（关系图需要独立节点）
phones(id uuid pk, user_id uuid, country_code text, number_masked text,
       number_encrypted text,                -- 号码本体加密存储
       verification_status text, note text,
       created_at bigint, updated_at bigint, version int, deleted_at bigint)

-- 软件（用户自己的软件条目）
software(id uuid pk, user_id uuid, template_id uuid null,
         name text, category text, official_url text, signup_url text,
         intro text, note text, tags text[],
         created_at bigint, updated_at bigint, version int,
         archived_at bigint, deleted_at bigint)

-- 软件账号（一个软件允许多个账号）
accounts(id uuid pk, user_id uuid, software_id uuid,
         nickname text,                        -- 主账号 / 工作账号
         display_name text,                    -- 平台显示名
         username text,                        -- 用户名/用户ID（与登录邮箱分开）
         purpose text,                         -- personal/work/project
         register_status text,                 -- 5 态
         usage_status text,                    -- 4 态
         -- 登录方式多选，明细在 account_login_methods
         twofa_status text, authenticator_status text,
         passkey_status text, trusted_device_status text,
         recovery_note text, note text,
         last_checked_at bigint,
         created_at bigint, updated_at bigint, version int,
         archived_at bigint, deleted_at bigint)

-- 登录方式（一个账号可多行：邮箱密码 / Google / GitHub / Apple / SSO / 其他）
account_login_methods(id uuid pk, user_id uuid, account_id uuid,
                      method text,               -- password/google/github/apple/sso/other
                      identifier text,           -- 该方式对应的邮箱或标识
                      identifier_kind text,      -- email/username/phone
                      is_primary boolean,
                      created_at bigint, updated_at bigint, deleted_at bigint)

-- 关系边：一切"谁绑了谁"都走这里
relations(id uuid pk, user_id uuid,
          source_type text, source_id uuid,  -- account / email / phone
          target_type text, target_id uuid,
          relation_type text,                -- 见 4.2
          is_primary boolean,
          note text,
          created_at bigint, updated_at bigint, deleted_at bigint)

-- 保险库（仅密文）
vault_configs(user_id uuid pk, vault_version int, kdf_algorithm text,
              kdf_params jsonb, salt text,
              wrapped_dek_pass text, wrapped_dek_recovery text,
              verifier text, created_at bigint, updated_at bigint)

vault_items(id uuid pk, user_id uuid, owner_type text, owner_id uuid,
            item_type text,                  -- recovery_code/backup_code/token/note
            label text,
            cipher_iv text, cipher_ct text,  -- AES-256-GCM
            remaining_count int,             -- 恢复码剩余数量
            last_used_at bigint,
            created_at bigint, updated_at bigint, version int, deleted_at bigint)

-- 标签
tags(id uuid pk, user_id uuid, name text, color text,
     created_at bigint, updated_at bigint)
tag_links(id uuid pk, user_id uuid, tag_id uuid,
          target_type text, target_id uuid)   -- software/account/email

-- 审计日志（追加写）
audit_logs(id uuid pk, user_id uuid, action text, target_type text,
           target_id uuid, result text, summary text, at bigint)

-- 待办的外部状态（待办本身派生，不落库；只记录"已忽略/处理中"）
todo_states(id uuid pk, user_id uuid, todo_key text,
            state text,                       -- ignored / in_progress
            updated_at bigint)

-- 导入批次（支持撤销）
import_batches(id uuid pk, user_id uuid, filename text, format text,
               mapping jsonb, status text, inserted int, skipped int,
               failed int, created_at bigint, undone_at bigint)

-- 导入列映射记忆
import_mapping_profiles(id uuid pk, user_id uuid,
                        signature text,           -- 列名集合的哈希
                        mapping jsonb, last_used_at bigint)
```

### 4.2 关系类型

| relation_type | 语义 |
|---|---|
| `login_email` | 登录邮箱 |
| `bound_email` | 账号资料绑定的邮箱 |
| `notification_email` | 通知邮箱 |
| `billing_email` | 账单邮箱 |
| `recovery_email` | 恢复邮箱 |
| `login_phone` / `bound_phone` / `recovery_phone` | 手机号三种用途 |
| `security_key` | 安全密钥关联 |

**核心约束：登录邮箱 ≠ 绑定邮箱 ≠ 恢复邮箱**，三者必须是三条独立关系，允许相同也允许不同。

### 4.3 公共表（只读，所有人可见）

```sql
software_templates(id uuid pk, name text, category text,
                   official_url text, signup_url text, description text,
                   registration_steps jsonb, prerequisites jsonb,
                   security_guidance jsonb, template_version int,
                   verified_at bigint, is_active boolean)

password_managers(id uuid pk, name text)   -- 仅用于"密码由哪个管理器管"的字典
```

---

## 5. 安全模型（决议 1A / 2A / 3A）

### 5.1 加密边界（v1.1 定稿）

| 数据 | 本地 | 云端 | 说明 |
|---|---|---|---|
| 邮箱、软件、账号、关系、标签 | 明文 | 明文 + RLS | 属"普通业务数据" |
| 手机号号码 | 加密 | 密文 | 展示用 `number_masked` 明文 |
| 恢复码 / 备用码 / 令牌 / 恢复文件 | **密文** | **密文** | 只有密文离开设备 |
| 密码 | **不存储** | 不存储 | 只记"已设置 + 由哪个管理器管" |

> 决策 D6（本地全明文、只做遮掩）**作废**，以本表为准。

### 5.2 密钥层级

```
口令 ──Argon2id(19MiB, t=2, p=1, salt)──► KEK
KEK ──AES-GCM unwrap──► DEK(32B, 随机生成)
恢复密钥 ──Argon2id(salt2)──► KEK2 ──unwrap──► DEK
DEK ──AES-256-GCM(iv, AAD=item_id)──► 条目密文
```

- 口令**同时**解锁 App 与保险库（决议 3A），不是只挡界面
- 解锁必须真正解密 `verifier`，错误口令必须失败
- 修改口令 = 重新包裹 DEK，历史密文不重加密
- 恢复密钥能解 DEK，否则只是摆设
- 自动锁定清除内存中的 DEK

### 5.3 首启与"稍后"

- 两个按钮：**是，设置本地口令 / 稍后**
- 选"稍后"：可管理邮箱、软件、普通关联；**不能保存敏感资料；不能同步**
- 任何需要写密文的操作必须先初始化保险库

### 5.4 服务端

- `anon` key 可进前端；`service_role` 绝不进前端
- 所有用户表 RLS：`auth.uid() = user_id`（读写同策略）
- Storage 私有桶 + 用户目录策略
- Edge Functions 必须校验调用者身份

---

## 6. 同步

- **记录级同步**，不做整库覆盖
- 每行携带 `updated_at`（ms）、`version`、`deleted_at`
- 乐观锁：`update ... where id=? and version=?`，冲突返回 0 行
- 冲突不静默：保留本地与远端两份，进待办让用户选
- 离线：本地 IndexedDB 可读写，网络恢复后补推
- 同步入口：设置 → 数据管理 → 同步；未初始化口令时禁用并说明原因

---

## 7. 导入（智能导入）

| 格式 | 处理 |
|---|---|
| XLSX / XLS | 解析工作表、表头行识别 |
| CSV | 编码嗅探（UTF-8/GBK） |
| JSON | 原生备份或第三方结构化导出 |
| HTML | 兼容旧版 Atlas 导出 |
| TXT | 简单清单，需要用户指定分隔规则 |

流程：上传 → 解析 → 字段映射（可记忆）→ 去重/冲突检测 → 预览 → 确认 → 批次记录（可撤销）。

三条铁律：不擅自覆盖、不强行归类、不预览不写入。

---

## 8. 界面规范（摘）

- 背景 `#F5F5F7`，卡片 `#FFFFFF`，主文字 `#171717`，次要 `#737373`，主操作 `#3478F6`
- 状态色：正常绿 / 待处理橙 / 异常红 / 归档灰 / 信息蓝；**只表意，不装饰**
- 标题 24 / 模块 18 / 卡片 16 / 正文 14 / 辅助 12；边距 20；卡片圆角 14；按钮高 46–50；列表行高 ≥56
- 页面结构统一：标题与状态 → 核心信息 → 关联信息 → 操作区
- 空状态给下一步入口；加载用骨架屏；失败给原因 + 重试
- 危险操作二次确认并列出影响范围
- 动效只做**状态反馈**，不做纯装饰；3D 网络仅邮箱档案，Canvas 2D 实现，节点数上限与降级策略必须内建

---

## 9. 部署

```
Cloudflare Pages（前端）── Supabase（Auth / Postgres / Storage / Edge Functions）
```

- 区域：ca-central-1（决议 8B，复用现有项目，清空 2.2 旧表后重建）
- 登录：邮箱 + 密码为主，魔法链接为辅（决议 9C）
- 分层：`services/{auth,db,sync,crypto,storage}` 各自独立，未来可替换 Supabase

---

## 10. 交付阶段

| 阶段 | 范围 | 验收 |
|---|---|---|
| P0 | 脚手架、路由、导航、Design Token、空壳页面 | 可跑通，无假数据 |
| P1 | 邮箱/软件/账号/关系 CRUD + 双维度状态 | 多账号互不混淆，关系准确 |
| P2 | 保险库：口令、Argon2id、AES-GCM、锁定、恢复密钥 | 错误口令必失败；库内无明文 |
| P3 | 注册引导、模板库、注册进度、待办、搜索、标签 | 引导可用，待办来自真实状态 |
| P4 | 导入（五格式）、导出、备份、迁移、批次撤销 | 导入失败不破坏原数据 |
| P5 | 3D 网络、动效、暗色模式、移动端与桌面端适配、部署验收 | 真机跑过，未测项明确列出 |

**P2 必须在正式录入真实恢复码之前完成**，不允许先存明文再补加密。

---

## 11. 本次 10 项决议

| # | 决议 |
|---|---|
| 1 | 本地真正加密（Argon2id + AES-GCM） |
| 2 | 密码不存储，只记状态与管理器 |
| 3 | 一个口令同时管 App 解锁与保险库解密 |
| 4 | 底部导航：首页 / 邮箱 / 软件 / 保险库 / 设置 |
| 5 | 首页用大圆角卡片导航，3D 网络只放邮箱档案 |
| 6 | 登记状态 5 态 + 使用状态 4 态，双维度 |
| 7 | 全项目统一命名 3 |
| 8 | 复用现有加拿大 Supabase 项目（需先清空 2.2 旧表） |
| 9 | 登录：邮箱 + 密码为主，魔法链接为辅 |
| 10 | 3D 网络用 Canvas 2D 伪 3D 实现 |

---

## 12. 与历史文档的差异对照

| 历史说法 | v1.1 定稿 |
|---|---|
| D6：本地不加密、只遮掩 | **作废**，改为真加密（§5.1） |
| 保险库以密码条目为核心 | 密码不存；保险库只存恢复码/备用码/令牌/备注 |
| 邮箱/账号明细用 `encrypted_payload` | 普通字段明文 + RLS；只有敏感项加密（§5.1） |
| 注册状态 3 态 / 4 态 | 统一 5 态（§3.1） |
| 账号状态两套说法 | 统一 4 态（§3.2） |
| 底部导航两套 | 统一 §2 一套 |
| 首页 = 3D 网络 | 首页 = 卡片导航；3D 网络在邮箱档案 |
| 关联关系类型仅 5 种邮箱类 | 扩为 8 类，含手机号与安全密钥（§4.2） |
| 导入仅 JSON 备份 | 五格式 + 字段映射 + 批次撤销 |

---

## 13. 已裁定事项（原未决）

| 项 | 裁定 |
|---|---|
| 2.2 旧表 | 已由用户自行清空；Supabase 管理令牌已撤销，不再由代理访问 |
| 恢复密钥形态 | **口令 + 助记词**（助记词用于恢复，二者都可解 DEK） |
| 模板库首版 | 20 个高频站点即可，人工核验 `verified_at` |
| 账号健康检查 | **打开应用时计算**，不做定时后台提醒 |
| TXT 导入 | 先只支持"一行一条"，不引入复杂分隔规则 |
