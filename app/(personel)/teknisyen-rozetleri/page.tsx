'use client';
import { TeamMotivation, TechnicianMotivation, PeerRecognition } from '@/components/motivation';
import { useState } from 'react';
import { useApp } from '@/components/store';
import { Avatar, Button, Card, Empty, Field, FormError, Modal, PageHeader, useFormRunner } from '@/components/ui';
import { awardTechnician, can, staffName, technicians } from '@/lib/commands';
import { fmtDateTime, today } from '@/lib/format';
import { performancePeriods, periodLabels, periodStart, scoreFormula, technicianPerformance, technicianOverview, type PerformancePeriod, type TechnicianPerformance } from '@/lib/technician-performance';
import { maskPersonal } from '@/lib/privacy';
import type { TechnicianBadge } from '@/lib/types';
import '@/app/technicians.css';

const number = (v: number | null, suffix = '') => v === null ? 'Veri yok' : `${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}${suffix}`;
export default function TechnicianAwardsPage() {
  const { state, actor } = useApp();
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<PerformancePeriod>('month');
  const [technician, setTechnician] = useState('');
  const [clock] = useState(() => new Date());
  if (!can(actor, 'award.read')) return <Empty title="Başarı kayıtlarını görme yetkiniz yok" />;
  const limited = actor.role === 'technician';
  const overview = limited ? state.technicianPerformance : technicianOverview(state, actor.userId, clock);
  const own = overview?.periods[period].own;
  const rows = limited ? (own ? [own] : technicianPerformance(state, period, clock).filter(r => r.id === actor.userId)) : technicianPerformance(state, period, clock);
  const visible = rows.filter(r => !technician || r.id === technician);
  const awards = (state.technicianAwards ?? []).filter(a => (!limited || a.technicianId === actor.userId) && (!technician || a.technicianId === technician)).slice().sort((a, b) => b.at.localeCompare(a.at));
  const winners = overview?.winners ?? [];
  const winner = winners.find(w => w.month === today(clock).slice(0, 7));
  const noteJobs = new Set(visible.flatMap(r => state.jobs.filter(j => j.technicianId === r.id && j.status === 'Teslim edildi').map(j => j.id)));
  const notes = limited ? [] : state.evaluations.filter(e => noteJobs.has(e.jobId) && Date.parse(e.at) >= periodStart(period, clock) && Date.parse(e.at) <= clock.getTime() && (e.punctuality + e.payment + e.communication) / 3 >= 4).slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  return <div className="technicians-page">
    <PageHeader title="Teknisyen başarıları" sub="Tamamlanan işler, düzenli teslim ve kayda geçen emek." actions={can(actor, 'award.write') && <Button variant="primary" icon="star" onClick={() => setOpen(true)}>Rozet / ödül ver</Button>} />
    <TeamMotivation />
    <div className="tech-toolbar"><div className="seg" role="group" aria-label="Performans dönemi">{performancePeriods.map(p => <button type="button" key={p} aria-pressed={period === p} className={period === p ? 'active' : ''} onClick={() => setPeriod(p)}>{periodLabels[p]}</button>)}</div>
      {!limited && <select aria-label="Teknisyen filtresi" value={technician} onChange={e => setTechnician(e.target.value)}><option value="">Tüm teknisyenler</option>{state.users.filter(u => u.role === 'technician').map(u => <option key={u.id} value={u.id}>{u.name}{u.active ? '' : ' (pasif)'}</option>)}</select>}
    </div>
    <Card title="Ayın teknisyeni" sub="Takvim ayı • en yüksek puan; eşitlikte zamanında teslim oranı. Teslimi olmayan aday seçilmez.">
      {winner ? <div className="tech-winner"><Avatar name={winner.name} size={42} /><div><strong>{winner.name}</strong><p>{number(winner.score)} / 100 puan · {winner.month} · ay henüz tamamlanmadı</p></div></div> : <p className="muted">Bu ay henüz tamamlanmış teslim yok.</p>}
    </Card>
    <div className="tech-cards">{visible.map(row => <PerformanceCard key={row.id} row={row} own={row.id === actor.userId} />)}</div>
    {!visible.length && <Empty title="Bu görünümde teknisyen kaydı yok" />}
    <Card title="Puan nasıl hesaplanır?" sub="Dönemlere göre aynı formül uygulanır; iş sayısı ve veri eksikliği sonucu etkiler."><p className="small">{scoreFormula}</p><p className="small muted mt">Zamanında teslim: söz verilen saatten en fazla 30 dakika sonra teslim. Ziyaret puanı; personelin dakiklik, ödeme ve iletişim puanlarının ortalamasıdır; müşteri memnuniyet anketi değildir. Bulgu fotoğrafları ek puan getirmez. İş yükü şu an açık olan işleri gösterir. Seri ve teslim hedefleri seçilen döneme aittir; rozet sayaçları da bu dönemi izler.</p></Card>
    {limited && <Card title="Ekip sıralaması" sub="Yalnız puan, sıra ve rozetler paylaşılır; diğer teknisyenlerin iş ve müşteri kayıtları gösterilmez.">{overview ? <ol className="tech-ranking">{overview.periods[period].standings.map(r => <li key={r.id} className={r.id === actor.userId ? 'is-own' : ''}><span className="mono">{r.rank}.</span><strong>{r.name}</strong><span>{number(r.score)} puan</span><BadgeCounts badges={r.badges} /><div className="tech-badges">{state.motivationView?.specialties[r.id]?.map(label=><span className="tag" key={label}>{label}</span>)}<span className="small muted">Müşteri teşekkürleri: {state.motivationView?.counts[r.id]?.customer ?? 0} · Akran: {state.motivationView?.counts[r.id]?.peer ?? 0}</span></div></li>)}</ol> : <p className="muted">Ekip özeti henüz yüklenmedi. Yalnız kendi kayıtlarınız gösteriliyor.</p>}</Card>}
    <div className="tech-columns"><Card title="Geçmiş ayların kazananları">{winners.filter(w => w.month !== today(clock).slice(0, 7)).length ? <ul className="tech-history">{winners.filter(w => w.month !== today(clock).slice(0, 7)).map(w => <li key={w.month}><span className="mono">{w.month}</span><strong>{w.name}</strong><span>{number(w.score)} puan</span></li>)}</ul> : <p className="muted">Son altı ayda sonuçlanmış bir dönem yok.</p>}</Card>
      <Card title="Ziyaretlerden teşekkür ve takdir notları" sub="Personelin yüksek puanlı ziyaret gerekçeleri; müşterinin yazdığı yorum değildir.">{notes.length ? <ul className="tech-notes">{notes.map(e => <li key={e.id}><p>{maskPersonal(e.reason, state.customers.map(c => c.name))}</p><small className="muted">{fmtDateTime(e.at)}</small></li>)}</ul> : <p className="muted">{limited ? 'Ziyaret gerekçeleri rol gizliliği nedeniyle paylaşılmaz; kartınızda yalnız toplu puan görünür.' : 'Görüntülenecek yüksek puanlı ziyaret notu yok.'}</p>}</Card>
    </div>
    <Card title="Ödül geçmişi" sub="Tüm zamanlar • en yeni kayıt üstte">{awards.length ? <ol className="tech-timeline">{awards.map(a => <li key={a.id}><time>{fmtDateTime(a.at)}</time><div><span className="tag">{a.badge}</span><h3>{a.title}</h3><strong>{limited ? actor.name : staffName(state, a.technicianId)}</strong><p>{maskPersonal(a.reason, state.customers.map(c => c.name))}</p>{a.reward && <p>Ödül: {maskPersonal(a.reward, state.customers.map(c => c.name))}</p>}</div></li>)}</ol> : <Empty title="Henüz takdir kaydı yok" />}</Card>
    <PeerRecognition />
    {open && <AwardForm onClose={() => setOpen(false)} />}
  </div>;
}
function BadgeCounts({ badges }: { badges: TechnicianPerformance['badges'] }) {
  return <div className="tech-badges">{Object.entries(badges).map(([badge, count]) => <span className="tag" key={badge}>{badge} ×{count}</span>)}{!Object.keys(badges).length && <span className="small muted">Bu dönemde rozet yok</span>}</div>;
}
function PerformanceCard({ row: r, own }: { row: TechnicianPerformance; own: boolean }) {
  return <Card className={'tech-card ' + (own ? 'is-own' : '')} title={<span className="tech-person"><Avatar name={r.name} size={36} /><span>{r.name}{own && <small>Kendi performansınız</small>}</span></span>} actions={<span className="tech-score">{number(r.score)}<small>/100 · sıra {r.rank}</small></span>}>
    <dl className="tech-metrics"><div><dt>Teslim edilen</dt><dd>{r.delivered}</dd></div><div><dt>Zamanında teslim</dt><dd>{number(r.onTimeRate === null ? null : r.onTimeRate * 100, '%')}<small>{r.onTime} / {r.delivered} iş</small></dd></div><div><dt>Ziyaret puanı</dt><dd>{number(r.reviewAverage, ' / 5')}<small>{r.reviews} ziyaret kaydı</small></dd></div><div><dt>Kayıtlı bulgu</dt><dd>{r.findings}<small>{r.photos} fotoğraflı</small></dd></div><div><dt>Acil teslim</dt><dd>{r.urgentOnTime} / {r.urgentDelivered}<small>zamanında / tamamlanan</small></dd></div><div><dt>Açık iş yükü</dt><dd>{r.workload}</dd></div></dl>
    <div className="tech-parts">{r.parts.map(p => <div key={p.key}><span>{p.label}</span><progress aria-label={`${p.label} puanı`} max={p.max} value={p.points} /><b>{number(p.points)} / {p.max}</b></div>)}</div>
    <BadgeCounts badges={r.badges} /><p className="small muted">{r.lastAwardDays === null ? 'Henüz ödül kaydı yok' : `Son ödülden bu yana ${r.lastAwardDays} gün`}</p>
    <TechnicianMotivation technicianId={r.id} />
    <div className="tech-milestones"><strong>Sonraki hedef: {r.nextMilestone}. teslim</strong><progress aria-label="Teslim hedefi" max={r.nextMilestone} value={r.delivered} /><span>Sonraki hedefe {r.remaining} iş</span><p>En uzun zamanında teslim serisi: <b>{r.longestStreak}</b> · Güncel seri: <b>{r.currentStreak}</b></p><p>10 işlik seri: {Math.min(r.currentStreak, 10)} / 10 · Beş tam puanlı ziyaret hedefi: {Math.min(r.fiveStars, 5)} / 5 (toplam {r.fiveStars})</p></div>
  </Card>;
}
function AwardForm({ onClose }: { onClose: () => void }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [technicianId, setTechnicianId] = useState(technicians(state)[0]?.id ?? '');
  return <Modal open title="Teknisyene rozet / ödül ver" onClose={onClose}><form className="form" onSubmit={e => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const input = { technicianId, badge: String(f.get('badge')) as TechnicianBadge, title: String(f.get('title')), reason: String(f.get('reason')), reward: String(f.get('reward')), jobId: String(f.get('jobId')) || undefined };
    void submit(() => run((s, a) => awardTechnician(s, a, input), 'Teknisyen rozeti kaydedildi'), onClose);
  }}><FormError error={error} /><div className="form-grid"><Field label="Teknisyen"><select required value={technicianId} onChange={e => setTechnicianId(e.target.value)}><option value="" disabled>Teknisyen seçin</option>{technicians(state).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Rozet"><select name="badge">{['Kalite', 'Dakiklik', 'İşbirliği', 'Ustalık'].map(b => <option key={b}>{b}</option>)}</select></Field><Field label="Başlık" wide><input name="title" required minLength={3} maxLength={100} /></Field><Field label="Gerekçe" wide><textarea name="reason" required minLength={5} maxLength={500} rows={3} /></Field><Field label="Ek ödül (isteğe bağlı)" wide><input name="reward" maxLength={200} placeholder="Örneğin eğitim katılımı veya teşekkür belgesi" /></Field><Field label="İlgili iş emri (isteğe bağlı)" wide><select key={technicianId} name="jobId"><option value="">İş emrine bağlı değil</option>{state.jobs.filter(j => j.technicianId === technicianId).map(j => <option key={j.id} value={j.id}>{j.no} · {j.status}</option>)}</select></Field></div><div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy || !technicianId}>Rozeti kaydet</button></div></form></Modal>;
}
