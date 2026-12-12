alter table reminder_logs
  add column customer_id uuid references customers(id),
  add column appointment_id uuid references appointments(id),
  add column follow_up_date date,
  add constraint reminder_logs_follow_up_result check (follow_up_date is null or result = 'Daha sonra aranacak');

create index reminder_logs_customer_at on reminder_logs (customer_id, at desc) where customer_id is not null;
create index reminder_logs_appointment_at on reminder_logs (appointment_id, at desc) where appointment_id is not null;
