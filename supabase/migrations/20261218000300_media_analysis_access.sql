-- AI ön değerlendirmesi yalnız personel API'sinden açılır; müşteri doğrudan SQL API'sinden okuyamaz.
revoke select on service_media from authenticated;
grant select(id,vehicle_id,job_id,inspection_id,path,caption,category,customer_visible,origin,attribution,at,by_name) on service_media to authenticated;
