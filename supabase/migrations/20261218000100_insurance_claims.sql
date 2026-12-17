-- Bir iş emrine bir hasar dosyası. Sigorta onayı tahsilat değildir.
alter table payments add column payer text not null default 'Müşteri' check (payer in ('Müşteri','Sigorta'));

create table insurance_claims (
  id uuid primary key references jobs(id),
  kind text not null check (kind in ('Kasko','Karşı taraf trafik sigortası')),
  status text not null check (status in ('Dosya hazırlanıyor','Eksper bekleniyor','Onay bekleniyor','Onaylandı','Reddedildi','İptal edildi')),
  insurer text not null check(length(insurer) between 2 and 100),
  policy_no text not null default '' check(length(policy_no)<=100),
  claim_no text not null default '' check(length(claim_no)<=100),
  incident_date date,
  expert text not null default '' check(length(expert)<=100),
  approval_reference text not null default '' check(length(approval_reference)<=100),
  approved_amount integer not null default 0 check(approved_amount>=0),
  approved_estimate_id uuid references estimates(id),
  documents text[] not null default '{}' check(documents <@ array['Ruhsat','Hasar / kaza tutanağı','Hasar fotoğrafları','Eksper raporu']::text[]),
  note text not null default '' check(length(note)<=600),
  updated_at timestamptz not null, updated_by_name text not null,
  position integer not null default 0,
  constraint insurance_approval_fields check (
    (status='Onaylandı' and approved_amount>0 and approved_estimate_id is not null and length(trim(claim_no))>0 and length(trim(approval_reference))>0)
    or (status<>'Onaylandı' and approved_amount=0 and approved_estimate_id is null)
  )
);
create index insurance_claims_status on insurance_claims(status);
alter table insurance_claims enable row level security;
revoke all on insurance_claims from anon, authenticated;
grant select on insurance_claims to authenticated;
grant all on insurance_claims to service_role;
create policy insurance_claims_staff on insurance_claims for select to authenticated using(is_staff());
