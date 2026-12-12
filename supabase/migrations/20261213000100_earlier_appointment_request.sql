alter table appointments add column earlier_reason text
  check (earlier_reason is null or char_length(btrim(earlier_reason)) between 5 and 300);
