alter table settings add column daily_capacity smallint not null default 12 check (daily_capacity between 1 and 200);
