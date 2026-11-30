-- Motivation configuration and append-only recognitions. API rules own authorization.
alter table settings add column if not exists motivation jsonb not null default '{"goals":{}}'::jsonb;
create table recognitions (
  id uuid primary key,
  kind text not null check (kind in ('customer','peer')),
  technician_id uuid not null references profiles(id),
  from_user uuid references profiles(id),
  from_customer uuid references customers(id),
  job_id uuid references jobs(id),
  message text not null default '',
  at timestamptz not null default now(),
  position integer not null default 0,
  check ((kind='customer' and from_customer is not null and from_user is null and job_id is not null and char_length(message)<=200)
      or (kind='peer' and from_user is not null and from_customer is null and job_id is null and from_user<>technician_id and char_length(message)<=140))
);
create unique index recognitions_customer_job on recognitions(job_id) where kind='customer';
create index recognitions_technician_at on recognitions(technician_id,at);
create index recognitions_peer_month on recognitions(from_user,at) where kind='peer';
alter table recognitions enable row level security;
revoke all on recognitions from anon,authenticated;
grant all on recognitions to service_role;
