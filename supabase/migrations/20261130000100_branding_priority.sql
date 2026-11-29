-- Firma görünümü (logo, renk, tema) ve iş emri önceliği. Geriye uyumlu: mevcut kayıtlar varsayılan değer alır.
alter table settings add column branding jsonb not null default '{}'::jsonb;
alter table settings add constraint settings_branding_object check (jsonb_typeof(branding) = 'object');
-- Logo veri URL'si olarak saklanır; her oturum yüklemesinde taşındığı için boyut sınırlıdır.
alter table settings add constraint settings_branding_size check (pg_column_size(branding) <= 160000);
alter table jobs add column priority text not null default 'Normal';
alter table jobs add constraint jobs_priority_check check (priority in ('Normal', 'Acil'));
create index jobs_open_promised_idx on jobs (promised_at) where status not in ('Teslim edildi', 'İptal');
