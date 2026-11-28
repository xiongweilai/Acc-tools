# Account Atlas 2.2

个人数字身份与账号资产管理中心。管理"软件 → 账号 → 邮箱"的资产与关联关系，密码/恢复码放进独立的零知识保险库。

不是密码管理器，不做自动填充、不碰真实网站登录、不同步邮箱收件箱。

| 首页 | 软件 | 我的 |
|---|---|---|
| ![首页](docs/screenshots/home.png) | ![软件](docs/screenshots/software.png) | ![我的](docs/screenshots/me.png) |

## 快速开始

```bash
npm install
npm run dev      # http://127.0.0.1:5173
```

生产构建与本地预览：

```bash
npm run build
npm run preview  # http://127.0.0.1:4173
```

首次打开会自动创建本地 IndexedDB，无需配置即可使用全部本地功能（含保险库）。

## 脚本

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器 |
| `npm run build` | 生产构建（输出 `dist/`） |
| `npm run preview` | 预览生产构建 |
| `npm run test:crypto` | 保险库加密单元测试（Node，9 项） |

## 目录结构

```
src/
  lib/
    models.ts       数据模型与中文标签
    db.ts           IndexedDB 封装（6 个实体 store + meta）
    crypto.ts       Argon2id 派生 / AES-256-GCM / 恢复密钥
    vault.ts        保险库：创建、解锁、改口令、轮换恢复密钥、加解密条目
    signature.ts    id 生成与记录指纹（导入去重用）
    sync.ts         Supabase 行映射与推送/拉取
    clipboard.ts    复制并 30 秒后清空
    templates.ts    官方软件模板库
  stores/
    app.ts          唯一数据源：CRUD、生命周期、待办派生、备份导入导出
    sync.ts         手动同步与冲突记录
  views/            首页 / 软件 / 软件详情 / 账号详情 / 关系 / 待办 / 我的 / 保险库
  components/       Icon / BottomNav / Sheet / ConfirmSheet / ToastHost
supabase/
  schema.sql        表结构 + 索引 + RLS 策略
SPEC.md             完整工程规范书（可直接交给其他 AI 继续开发）
```

## 安全模型（摘要）

```
口令 ──Argon2id(19MiB,t=2,p=1)──► KEK ──AES-GCM unwrap──► 主密钥(32B)
恢复密钥 ──Argon2id────────────► KEK ──AES-GCM unwrap──► 主密钥
                                                      │
                            条目密文 ◄── AES-256-GCM(MK, AAD=secret:id)
```

- 主密钥随机生成，只存在于解锁后的内存；改口令只重新包裹主密钥
- 每条密文独立 IV，AAD 绑定条目 id（密文挪用到别的条目会解密失败）
- 云端只存 `iv` + `ct`；口令与明文永不上传
- 忘记口令且丢失恢复密钥 = 永久不可解，没有找回后门（设计取舍）
- 复制密码后 30 秒自动清空剪贴板

## 接入 Supabase（可选，Phase 2）

1. 新建项目，区域选 `ap-southeast-1`
2. SQL Editor 整段执行 [`supabase/schema.sql`](supabase/schema.sql)
3. 打开应用「我的 → 同步」，填 Project URL 与 anon key，保存
4. 注册 / 登录，点「立即手动同步」

未配置时应用完全离线可用，同步区域只提示、不阻塞任何本地功能。

## 部署（Cloudflare Pages）

```bash
npm run build
npx wrangler pages deploy dist --project-name account-atlas
```

路由使用 hash 模式，Pages 不需要额外的重写规则。

## 已验证

| 验证项 | 结果 |
|---|---|
| `npm run build` | 通过（116 modules，约 1.5s） |
| 保险库加密单测（Node） | 9/9 通过：错误口令拒绝、往返一致、恢复密钥解锁、AAD 防挪移 |
| 浏览器端到端（Edge CDP 真实驱动） | 13/13 通过：建软件 → 建账号 → 建邮箱 → 创建保险库 → 登记密文 |

## 路线图

- **Phase 2**：Supabase 实测校准、冲突逐条解决 UI
- **Phase 3**：PWA（`vite-plugin-pwa`）、部署与自定义域名
- **后续**：密码强度/复用检测、批量导入（Bitwarden CSV / KeePass XML）

## 边界

不负责真实网站注册与登录验证、不同步邮箱收件箱、不做自动填充、不做团队协作、不发邮件/短信/系统通知、不替代专业密码管理器。

在 Atlas 里删除记录，不会影响真实网站上的账号。
