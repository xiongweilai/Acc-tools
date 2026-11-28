-- Account Atlas 2.2 — Supabase / PostgreSQL 15 schema
-- 在 Supabase SQL Editor 中整段执行；所有表启用 RLS，只能访问自己的数据。
-- 时间统一使用 bigint 毫秒时间戳，便于客户端直接比较，避免时区问题。

-- =========================================================
-- 软件
-- =========================================================
create table if not exists public.software (
  user_id       uuid        not null references auth.users (id) on delete cascade,
  id            text        not null,
  name          text        not null default '',
  homepage      text        not null default '',
  register_url  text        not null default '',
  intro         text        not null default '',
  category      text        not null default '',
  security_note text        not null default '',
  steps         jsonb       not null default '[]'::jsonb,
  tags          jsonb       not null default '[]'::jsonb,
  created_at    bigint      not null,
  updated_at    bigint      not null,
  archived_at   bigint,
  deleted_at    bigint,
  version       integer     not null default 1,
  primary key (user_id, id)
);

-- =========================================================
-- 账号
-- =========================================================
create table if not exists public.accounts (
  user_id         uuid    not null references auth.users (id) on delete cascade,
  id              text    not null,
  software_id     text    not null,
  label           text    not null default '',
  username        text    not null default '',
  register_status text    not null default 'unsure'
                          check (register_status in ('created', 'pending', 'unsure')),
  usage_status    text    not null default 'active'
                          check (usage_status in ('active', 'paused', 'banned', 'retired')),
  note            text    not null default '',
  tags            jsonb   not null default '[]'::jsonb,
  created_at      bigint  not null,
  updated_at      bigint  not null,
  archived_at     bigint,
  deleted_at      bigint,
  version         integer not null default 1,
  primary key (user_id, id)
);

-- =========================================================
-- 邮箱
-- =========================================================
create table if not exists public.emails (
  user_id     uuid    not null references auth.users (id) on delete cascade,
  id          text    not null,
  address     text    not null default '',
  provider    text    not null default '',
  note        text    not null default '',
  tags        jsonb   not null default '[]'::jsonb,
  created_at  bigint  not null,
  updated_at  bigint  not null,
  archived_at bigint,
  deleted_at  bigint,
  version     integer not null default 1,
  primary key (user_id, id)
);

-- =========================================================
-- 关联关系（独立于实体，解除关联只删这一行）
-- =========================================================
create table if not exists public.relations (
  user_id    uuid    not null references auth.users (id) on delete cascade,
  id         text    not null,
  from_type  text    not null check (from_type in ('account', 'email')),
  from_id    text    not null,
  to_type    text    not null check (to_type in ('account', 'email')),
  to_id      text    not null,
  kind       text    not null check (kind in ('register', 'login', 'recovery', 'notify', 'bind')),
  created_at bigint  not null,
  updated_at bigint  not null,
  deleted_at bigint,
  primary key (user_id, id)
);

-- =========================================================
-- 保险库密文（只有密文，没有明文字段）
-- =========================================================
create table if not exists public.secrets (
  user_id    uuid    not null references auth.users (id) on delete cascade,
  id         text    not null,
  owner_type text    not null check (owner_type in ('account', 'email', 'software', 'other')),
  owner_id   text,
  label      text    not null default '',
  kind       text    not null check (kind in ('password', 'recovery', 'token', 'note')),
  iv         text    not null,
  ct         text    not null,
  created_at bigint  not null,
  updated_at bigint  not null,
  deleted_at bigint,
  primary key (user_id, id)
);

-- =========================================================
-- 索引：同步游标查询
-- =========================================================
create index if not exists software_updated_idx on public.software (user_id, updated_at);
create index if not exists accounts_updated_idx on public.accounts (user_id, updated_at);
create index if not exists emails_updated_idx   on public.emails   (user_id, updated_at);
create index if not exists relations_updated_idx on public.relations (user_id, updated_at);
create index if not exists secrets_updated_idx  on public.secrets  (user_id, updated_at);

create index if not exists accounts_software_idx on public.accounts (user_id, software_id);
create index if not exists relations_from_idx    on public.relations (user_id, from_id);
create index if not exists relations_to_idx      on public.relations (user_id, to_id);
create index if not exists secrets_owner_idx     on public.secrets (user_id, owner_type, owner_id);

-- =========================================================
-- 行级安全：默认全关，只放行本人
-- =========================================================
alter table public.software  enable row level security;
alter table public.accounts  enable row level security;
alter table public.emails    enable row level security;
alter table public.relations enable row level security;
alter table public.secrets   enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['software', 'accounts', 'emails', 'relations', 'secrets']
  loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );
  end loop;
end $$;

-- =========================================================
-- 保险库配置（可选：口令盐与包裹后的主密钥，禁止存明文）
-- 客户端默认只把配置留在 IndexedDB；如需多端共用保险库，再启用这张表。
-- =========================================================
create table if not exists public.vault_configs (
  user_id        uuid    primary key references auth.users (id) on delete cascade,
  version        integer not null default 1,
  kdf_m          integer not null,
  kdf_t          integer not null,
  kdf_p          integer not null,
  salt           text    not null,
  recovery_salt  text    not null,
  wrap_pass_iv   text    not null,
  wrap_pass_ct   text    not null,
  wrap_rec_iv    text    not null,
  wrap_rec_ct    text    not null,
  verifier_iv    text    not null,
  verifier_ct    text    not null,
  created_at     bigint  not null,
  updated_at     bigint  not null
);

alter table public.vault_configs enable row level security;

drop policy if exists "own vault config" on public.vault_configs;
create policy "own vault config" on public.vault_configs
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
