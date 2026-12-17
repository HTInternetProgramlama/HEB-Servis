-- Galeri metadatası durum anlık görüntüsünden bağımsız saklanır; eski fotoğraflar korunur.
select id from app_control where id=1 for update;
create table service_media (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  job_id uuid references jobs(id) on delete cascade,
  inspection_id uuid references inspections(id) on delete cascade,
  path text not null unique,
  caption text not null check(length(caption) between 2 and 160),
  category text not null default 'Kontrol' check(category in ('Kabul','Kontrol','Onarım','Son kontrol','Diğer')),
  customer_visible boolean not null default false,
  origin text not null default 'Servis fotoğrafı' check(origin in ('Servis fotoğrafı','Temsili örnek')),
  attribution text not null default '',
  analysis jsonb,
  at timestamptz not null default now(), by_name text not null,
  check(inspection_id is null or job_id is not null)
);
create index service_media_vehicle on service_media(vehicle_id,at desc);
create index service_media_job on service_media(job_id);
insert into service_media(vehicle_id,job_id,inspection_id,path,caption,customer_visible,origin,attribution,at,by_name)
select j.vehicle_id,j.id,i.id,i.photo_path,left(i.item,160),i.customer_visible and i.source<>'Ön değerlendirme',
  case when i.note ~* 'temsili|sunum örneği' then 'Temsili örnek' else 'Servis fotoğrafı' end,
  case when i.note ~* 'temsili|sunum örneği' then i.note else '' end,i.at,i.by_name
from inspections i join jobs j on j.id=i.job_id where i.photo_path is not null and i.photo_path<>'';
-- Uzun sunum açıklamaları iş notlarından alınır; kaynak/lisans galeride saklanır.
update service_media set attribution=substring(attribution from position('Temsili sunum fotoğrafı' in attribution)) where origin='Temsili örnek' and position('Temsili sunum fotoğrafı' in attribution)>0;
delete from customer_notes where text like 'Sunum örneği (heb-presentation-20261217):%';
update inspections set note=regexp_replace(note,E'\nTemsili sunum fotoğrafı;.*$','','s') where note like E'%\nTemsili sunum fotoğrafı;%';
update inspections set note='Filtre karşılaştırma görseli.' where note like 'Sunum örneği: yalnız personele açık karşılaştırma fotoğrafı;%';
update app_control set revision=revision+1 where id=1;
alter table service_media enable row level security;
revoke all on service_media from anon,authenticated;
grant select on service_media to authenticated;
grant all on service_media to service_role;
create policy service_media_read on service_media for select to authenticated using (
  is_staff()
  or (my_role()='technician' and exists(select 1 from jobs j where j.id=service_media.job_id and j.technician_id=auth.uid() and j.vehicle_id=service_media.vehicle_id))
  or (my_role()='customer' and exists(select 1 from vehicles v where v.id=service_media.vehicle_id and v.customer_id=my_customer())
      and ((service_media.inspection_id is null and service_media.customer_visible) or exists(select 1 from inspections i where i.id=service_media.inspection_id and i.customer_visible and i.source<>'Ön değerlendirme')))
);
