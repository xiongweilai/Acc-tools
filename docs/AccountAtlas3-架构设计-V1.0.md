# Account Atlas 3 — 技术架构与数据库设计方案

> 记录时间：2026-11-29
> 来源：用户提供的设计稿原文（逐字保存，未做改写）
> 版本：V1.0（架构设计稿）
> 项目定位：个人数字身份与应用关系管理中心
> 开发模式：独立一步完成，不从简

---

## 一、项目总体架构

### 1.1 技术选型

| 模块 | 技术 | 用途 |
|---|---|---|
| 前端 | HTML / CSS / JavaScript 或模块化前端框架 | 用户界面与业务交互 |
| 前端托管 | Cloudflare Pages | 网站部署 |
| 数据库 | Supabase PostgreSQL | 用户数据与关系数据 |
| 用户认证 | Supabase Auth | 注册、登录、会话管理 |
| 文件存储 | Supabase Storage | 加密备份文件 |
| 服务端逻辑 | Supabase Edge Functions | 必要的可信服务端操作 |
| 本地存储 | IndexedDB | 本地缓存与加密数据 |
| 数据加密 | AES-256-GCM | 敏感资料加密 |
| 密钥派生 | Argon2id（优先） | 从用户口令派生密钥 |

注意：加密实现必须使用经过审查的密码学库。不能自行设计加密算法，也不能把普通 SHA-256 当作密码派生算法。

### 1.2 系统结构

```
Cloudflare Pages
└── Account Atlas 前端
    ├── 首页与导航
    ├── 邮箱中心
    ├── 软件中心
    ├── 关联中心
    ├── 安全保险库
    ├── 官方模板库
    ├── 注册引导
    ├── 导入与备份
    └── 设置中心
        |
        | Supabase SDK
        |
Supabase
├── Auth：用户认证
├── PostgreSQL：业务数据
├── Storage：加密备份
└── Edge Functions：服务端逻辑

用户设备本地：
├── IndexedDB：本地缓存
├── 加密密钥管理
├── 保险库解密
└── 离线数据处理
```

原则：前端负责界面和业务交互，Supabase 提供后端服务。不得把高权限服务器密钥放入前端。

---

## 二、数据库总体设计

数据库采用关系型设计，不把整个应用的数据塞进一个 JSON 文件。

每个用户的数据必须有明确的 user_id，并通过数据库 RLS 策略隔离。

### 2.1 用户与认证

**profiles**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 对应 Auth 用户 ID |
| display_name | TEXT | 显示名称 |
| avatar_url | TEXT | 头像 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

用户认证交由 Supabase Auth 负责，不在 profiles 中保存登录密码。

### 2.2 邮箱中心

**email_profiles**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 邮箱资料 ID |
| user_id | UUID | 所属用户 |
| encrypted_payload | JSONB | 加密后的邮箱详细资料 |
| status | TEXT | 使用状态 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

邮箱详细资料包括：

- 邮箱地址
- 邮箱服务商
- 邮箱用途
- 显示名称
- 注册日期
- 恢复邮箱
- 恢复手机号
- 邮箱验证状态
- 2FA 状态
- 安全备注

敏感字段在客户端加密后保存，不在数据库中保存明文。

### 2.3 软件中心

**software_catalog**

公共软件模板目录，不属于任何个人用户。

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 软件 ID |
| name | TEXT | 软件名称 |
| category | TEXT | 分类 |
| official_url | TEXT | 官方主页 |
| signup_url | TEXT | 官方注册入口 |
| description | TEXT | 软件介绍 |
| template_version | INTEGER | 模板版本 |
| verified_at | TIMESTAMPTZ | 最近核验时间 |
| is_active | BOOLEAN | 是否启用 |

**user_software_accounts**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 软件账户 ID |
| user_id | UUID | 所属用户 |
| software_id | UUID | 对应软件 |
| encrypted_payload | JSONB | 加密后的账户资料 |
| registration_status | TEXT | 注册进度 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

一个软件允许拥有多个独立账户。

例如：

- 一个 Cloudflare 软件目录记录。
- Cloudflare 个人账户 A。
- Cloudflare 个人账户 B。
- 两个账户拥有独立的登录身份、安全资料和恢复信息。

不得因为软件名称相同而自动合并账户。

### 2.4 账号关联中心

**relationship_edges**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 关联 ID |
| user_id | UUID | 所属用户 |
| source_type | TEXT | 来源类型 |
| source_id | UUID | 来源记录 |
| target_type | TEXT | 目标类型 |
| target_id | UUID | 目标记录 |
| relation_type | TEXT | 关系类型 |
| created_at | TIMESTAMPTZ | 创建时间 |

关系类型包括：

- login_email：登录邮箱
- bound_email：绑定邮箱
- notification_email：通知邮箱
- billing_email：账单邮箱
- recovery_email：恢复邮箱
- login_phone：登录手机号
- bound_phone：绑定手机号
- recovery_phone：恢复手机号
- security_key：安全密钥关联

邮箱和手机号的具体值不写入关系表。

关系图必须由真实关系数据生成，禁止为视觉效果虚构节点或连线。

### 2.5 安全保险库

**vault_metadata**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 保险库 ID |
| user_id | UUID | 所属用户 |
| vault_version | INTEGER | 加密格式版本 |
| kdf_algorithm | TEXT | 密钥派生算法 |
| kdf_parameters | JSONB | KDF 参数 |
| salt | TEXT | 随机盐 |
| encrypted_dek | TEXT | 加密后的数据密钥 |
| encryption_algorithm | TEXT | 加密算法 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

**vault_items**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 保险库项目 ID |
| user_id | UUID | 所属用户 |
| encrypted_payload | JSONB | 加密内容 |
| item_version | INTEGER | 项目版本 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

保险库内容包括：

- 2FA 备用代码
- 账户恢复代码
- 应急恢复资料
- 加密文本资料
- 加密文件索引

禁止明文保存敏感资料。

---

## 三、客户端加密设计

这是整个项目最重要的安全模块。

### 3.1 加密原则

采用信封加密结构：

1. 用户设置本地保险库口令。
2. 使用 Argon2id 从口令派生密钥。
3. 使用派生密钥加密随机生成的数据密钥 DEK。
4. 使用 DEK 加密具体保险库内容。
5. 上传数据库的只有密文、随机盐、必要的算法参数和加密后的 DEK。

每条敏感数据应使用独立随机 nonce，并采用认证加密。

加密上下文应包含记录 ID、用户 ID、字段用途及版本等信息，避免密文被错误地挪用到其他记录。

### 3.2 解锁与自动锁定

- 本地口令必须真正参与解密过程。
- 错误口令必须解密失败。
- 不允许只判断输入是否为空。
- 自动锁定时清理内存中的解密密钥。
- 复制恢复代码时必须经过解锁验证。
- 保险库锁定不应影响普通资料浏览。
- 不得在 localStorage 中保存明文口令或解密密钥。

### 3.3 口令丢失处理

必须明确告知用户：

如果保险库口令丢失，同时没有独立恢复密钥或有效恢复备份，保险库内容可能无法恢复。

建议提供独立恢复密钥，并在初始化时引导用户离线保存。

恢复密钥本身不得与加密保险库一起明文上传。

### 3.4 加密边界

普通业务资料和敏感保险库资料分开管理。

第一版采用混合方案：

- 用户资料和敏感身份字段：客户端加密。
- 关联关系：保存必要的记录 ID 和关系类型。
- 软件公共模板：普通数据库字段。
- 保险库：全部客户端加密。
- 备份文件：客户端整体加密后上传。

这样可以兼顾数据安全、关系图展示和跨设备同步。

---

## 四、权限与数据隔离

### 4.1 RLS 强制要求

所有用户私有数据表启用 Row Level Security。

核心规则：

用户只能读取、创建、修改和删除 user_id 等于当前认证用户 ID 的记录。

所有写入操作都必须验证所属用户身份。

不得只依赖前端隐藏按钮来实现权限控制。

### 4.2 数据库权限

- anon key：允许前端初始化 Supabase 客户端，但不能绕过 RLS。
- service_role：只允许可信服务端使用。
- 禁止在 HTML、JavaScript、公开仓库或浏览器配置中暴露 service_role。
- Storage 使用私有 Bucket 和用户目录权限策略。
- Edge Functions 必须验证调用者身份和操作权限。

### 4.3 删除与审计

- 重要数据优先采用软删除。
- 删除操作记录时间和对象 ID。
- 导入批次必须能够追溯。
- 批量导入不能直接覆盖现有记录。
- 任何删除、覆盖、恢复操作都应有明确确认。
- 不允许通过导入流程静默删除旧数据。

---

## 五、注册引导与官方模板库

新增公共模板体系。

**registration_templates**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 模板 ID |
| software_id | UUID | 对应软件 |
| registration_steps | JSONB | 注册步骤 |
| prerequisites | JSONB | 注册前准备 |
| security_guidance | JSONB | 安全建议 |
| official_signup_url | TEXT | 官方注册入口 |
| version | INTEGER | 模板版本 |
| verified_at | TIMESTAMPTZ | 核验时间 |
| status | TEXT | 模板状态 |

注册状态：

- not_planned：未计划
- pending：待创建
- in_progress：注册中
- created：已创建，资料待完善
- completed：已完善

用户选择未创建时，进入注册引导；打开官方网站后由用户自行完成注册；返回 Atlas 后由用户确认完成，再进入现有四步账号登记流程。

系统不能声称自动验证第三方注册是否成功。

官方主页和注册入口必须区分。模板应优先使用经过核验的官方域名。

---

## 六、数据同步机制

### 6.1 同步目标

支持：

- 手机和电脑共用数据。
- 多设备登录。
- 网络恢复后重新同步。
- 离线查看已经缓存的数据。
- 同步冲突检测。
- 加密保险库跨设备同步。

### 6.2 同步原则

采用记录级同步，不采用整库覆盖。

每条数据应包含：

- id
- user_id
- updated_at
- version
- deleted_at

更新时使用版本号进行乐观并发控制。

如果两个设备同时修改同一条记录：

- 检测版本冲突。
- 保留服务端版本和本地版本。
- 交给用户选择或合并。
- 禁止静默覆盖。

### 6.3 离线机制

第一版优先支持：

- 已缓存普通资料离线查看。
- 网络恢复后同步。
- 未同步数据显示明确状态。

保险库离线访问必须先解锁本地已缓存的密文。

---

## 七、导入与备份

支持格式：

- XLSX
- XLS
- CSV
- JSON
- HTML
- TXT

导入流程：

1. 上传文件。
2. 解析文件与工作表。
3. 智能识别字段。
4. 用户确认字段映射。
5. 检测重复记录和冲突。
6. 预览新增、更新建议、冲突和无法识别的数据。
7. 用户确认导入。
8. 创建导入批次记录。
9. 提供批次撤销能力。

禁止自动覆盖现有记录。

备份机制：

- 普通资料可导出为结构化备份。
- 敏感资料必须先加密。
- 完整备份支持客户端加密。
- 恢复前先进行文件校验。
- 恢复失败不得破坏原有数据。

---

## 八、项目目录建议

```
AccountAtlas-2.2/
├── index.html
├── src/
│   ├── app/
│   ├── components/
│   ├── pages/
│   │   ├── dashboard/
│   │   ├── email-center/
│   │   ├── software-center/
│   │   ├── relationship-center/
│   │   ├── vault/
│   │   ├── registration/
│   │   ├── import-export/
│   │   └── settings/
│   ├── services/
│   │   ├── auth/
│   │   ├── database/
│   │   ├── sync/
│   │   ├── encryption/
│   │   └── storage/
│   ├── models/
│   ├── utils/
│   └── styles/
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed/
├── tests/
├── docs/
├── package.json
└── README.md
```

如果使用其他前端框架，目录可以调整，但模块职责必须保留。

---

## 九、开发阶段与验收要求

### P0：基础架构

- 建立独立 2.2 项目。
- 配置 Cloudflare Pages。
- 建立 Supabase 项目。
- 建立数据库迁移文件。
- 完成用户认证。
- 完成 RLS。
- 完成基础页面框架。

验收：两个不同用户不能读取或修改彼此数据。

### P1：核心业务

- 邮箱中心。
- 软件中心。
- 多账户管理。
- 关联中心。
- 官方模板库。
- 注册引导与注册进度。

验收：邮箱与软件账户双向关联准确，多个软件账户互不混淆。

### P2：安全保险库

- 加密模块。
- 保险库初始化。
- 口令验证。
- 加密与解密。
- 自动锁定。
- 恢复密钥。
- 加密同步。

验收：错误口令无法解密；数据库和备份中不能出现明文恢复代码。

### P3：数据管理

- 导入。
- 字段映射。
- 重复检测。
- 冲突处理。
- 备份。
- 恢复。
- 批次撤销。

验收：导入失败不会破坏原有数据；备份能够真实恢复。

### P4：部署与稳定性

- 手机端测试。
- 桌面端测试。
- 多设备同步。
- 权限测试。
- 离线测试。
- 异常恢复测试。

验收：所有已完成功能经过实际运行验证，未测试项目明确列出。

---

## 十、开发纪律

1. Account Atlas 2.2 原文件保持不变。
2. 3 使用独立项目目录和独立 Supabase 项目。
3. 允许一次性生成整个系统。
4. 每个阶段先给出计划，再执行编码。
5. 不允许删除已经确认的产品需求。
6. 不允许用静态假数据冒充真实后端功能。
7. 不允许把未运行的功能标记为测试通过。
8. 不允许将高权限密钥暴露给浏览器。
9. 不允许明文保存保险库内容。
10. 每阶段交付源码、数据库迁移文件、测试报告和部署说明。

---

## 十一、当前决策状态

已确定：

- 产品方向。
- 前端与后端分离。
- Cloudflare Pages + Supabase。
- 客户端加密保险库。
- 多账户和多对多关联关系。
- 注册引导与官方模板库。
- 分阶段开发。

尚待确认：

- 最终前端框架。
- Supabase 具体部署区域。
- 用户登录方式。
- 保险库恢复密钥交互。
- 是否需要邀请其他用户或共享功能。
