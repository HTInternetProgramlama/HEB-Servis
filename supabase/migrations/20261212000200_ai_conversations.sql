create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  mode text not null check (mode in ('inspection', 'intake', 'repair', 'verify', 'ask', 'guide')),
  title text not null check (char_length(title) between 1 and 120),
  messages jsonb not null check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) between 2 and 100),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_recent on ai_conversations(user_id, updated_at desc, id desc);
alter table ai_conversations enable row level security;
revoke all on ai_conversations from anon, authenticated;
grant select, insert, update on ai_conversations to service_role;
