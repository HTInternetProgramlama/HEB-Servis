alter table vehicles add column warranty_until date;
alter table vehicles add column warranty_km integer check (warranty_km >= 0);
