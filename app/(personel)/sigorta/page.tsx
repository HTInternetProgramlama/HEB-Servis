'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/store';
import { Card, Empty, PageHeader, Search, Stat, Status } from '@/components/ui';
import { VehicleCell } from '@/components/vehicle-identity';
import { can, insuranceBalances } from '@/lib/rules';
import { fold, money } from '@/lib/format';
import { detailHref } from '@/lib/routes';
import { insuranceStatuses } from '@/lib/types';

export default function InsurancePage() {
  const { state, actor } = useApp();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  if (!can(actor, 'payment.read')) return <Empty icon="lock" title="Bu bölüme erişiminiz yok" />;
  const all = state.jobs.filter(job => job.insurance);
  const jobs = all.filter(job => {
    const vehicle = state.vehicles.find(v => v.id === job.vehicleId);
    return (!status || job.insurance!.status === status) && fold(`${job.no} ${vehicle?.plate} ${vehicle?.brand} ${vehicle?.model} ${job.insurance!.insurer} ${job.insurance!.claimNo}`).includes(fold(query));
  });
  const pending = all.filter(job => ['Dosya hazırlanıyor', 'Eksper bekleniyor', 'Onay bekleniyor'].includes(job.insurance!.status)).length;
  return <>
    <PageHeader title="Sigorta ve kasko" sub="Hasar dosyaları, şirket onayları ve sigortadan beklenen ödemeler" actions={<Link className="btn" href="/is-emirleri">İş emirlerinden dosya aç</Link>} />
    <div className="stats">
      <Stat label="Hasar dosyası" value={all.length} foot="İş emrine bağlı kayıtlar" />
      <Stat label="İşlem / onay bekleyen" value={pending} foot="Evrak, eksper veya şirket kararı" />
      <Stat label="Sigortadan kalan alacak" value={money(all.reduce((n, job) => n + insuranceBalances(job).insuranceRemaining, 0))} foot="Onaylanmış, henüz tahsil edilmemiş" />
      <Stat label="Tekrar teyit gereken" value={all.filter(job => insuranceBalances(job).needsReview).length} foot="Servis teklifinin sürümü değişti" />
    </div>
    <div className="toolbar">
      <Search value={query} onChange={setQuery} placeholder="Plaka, şirket veya dosya numarası ara" />
      <label className="inline-field">Durum<select value={status} onChange={e => setStatus(e.target.value)}><option value="">Tüm durumlar</option>{insuranceStatuses.map(value => <option key={value}>{value}</option>)}</select></label>
    </div>
    <Card title="Hasar dosyaları" sub="Dosyayı ilgili iş emrinin Sigorta / kasko sekmesinden düzenleyebilirsiniz." flush>
      {jobs.length ? <div className="table-wrap"><table className="table"><thead><tr><th>İş emri / dosya</th><th>Araç</th><th>Şirket / kapsam</th><th>Durum</th><th className="num">Şirket payı</th><th className="num">Sigortadan kalan</th><th className="num">Müşteriden kalan</th></tr></thead><tbody>{jobs.map(job => {
        const claim = job.insurance!, sums = insuranceBalances(job);
        return <tr key={job.id}>
          <td><Link className="strong" href={detailHref('/is-emirleri/detay', job.id) + '&tab=insurance'}>{job.no}</Link><small className="cell-sub">{claim.claimNo || 'Dosya no bekleniyor'}</small></td>
          <td><VehicleCell art={false} vehicle={state.vehicles.find(v => v.id === job.vehicleId)} /></td>
          <td>{claim.insurer}<small className="cell-sub">{claim.kind}</small></td>
          <td><Status value={claim.status} />{sums.needsReview && <small className="cell-sub text-bad">Teklif teyidi gerekli</small>}</td>
          <td className="num">{claim.status === 'Onaylandı' ? money(sums.insuranceShare) : '—'}</td>
          <td className="num strong">{claim.status === 'Onaylandı' ? money(sums.insuranceRemaining) : '—'}</td>
          <td className="num">{['Dosya hazırlanıyor', 'Eksper bekleniyor', 'Onay bekleniyor'].includes(claim.status) ? 'Henüz netleşmedi' : money(sums.customerRemaining)}</td>
        </tr>;
      })}</tbody></table></div> : <Empty icon="clipboard" title={all.length ? 'Aramanıza uygun dosya yok' : 'Henüz hasar dosyası açılmadı'} />}
    </Card>
    <p className="small muted">Şirket onayı alınan para değildir. Tahsilat yalnız ödeme servise ulaştığında kaydedilir. Onay bekleyen dosyalarda müşteri payı henüz kesinleşmemiştir.</p>
  </>;
}
