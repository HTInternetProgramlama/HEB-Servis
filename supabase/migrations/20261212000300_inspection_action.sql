alter table inspections add column action_note text;

alter policy inspections_read on inspections using (
  can_read_job(job_id) and (my_role() <> 'customer' or (customer_visible and source <> 'Ön değerlendirme'))
);

alter policy service_photo_read on storage.objects using (
  bucket_id = 'service-photos' and exists (
    select 1 from inspections i
    where i.photo_path = name and can_read_job(i.job_id)
      and (my_role() <> 'customer' or (i.customer_visible and i.source <> 'Ön değerlendirme'))
  )
);
