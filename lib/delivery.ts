/**
 * Tahmini teslim: öneri hesabı ve iş emrinin teslim durumunun (gecikti / riskli / bugün / zamanında) tek kaynağı.
 * Saf fonksiyonlar; ekranlar, kurallar ve yapay zekâ özetleri aynı sınıflandırmayı kullanır.
 */
import { addDays, minutes, today, weekday } from './format';
import type { Job, JobPriority, Settings, State } from './types';

export const priorities: JobPriority[] = ['Normal', 'Acil'];
export const isUrgent = (j: Pick<Job, 'priority'>) => j.priority === 'Acil';
const closed = (j: Job) => j.status === 'Teslim edildi' || j.status === 'İptal';
/** Teslimi bekleyen iş: araç henüz hazır değil. "Teslime hazır" iş gecikmiş sayılmaz; araç müşteriyi bekliyor. */
export const inProgress = (j: Job) => !closed(j) && j.status !== 'Teslime hazır';

export type DeliveryTone = 'late' | 'risk' | 'today' | 'ok' | 'ready' | 'closed';
export interface DeliveryInfo { tone: DeliveryTone; label: string; minutesLeft: number; progress: number }

const RISK_MINUTES = 90;
const early = new Set(['Kabul edildi', 'İnceleniyor', 'Onay bekliyor', 'Parça bekliyor']);

export function duration(mins: number) {
  const m = Math.abs(Math.round(mins));
  if (m < 60) return `${m} dk`;
  if (m < 24 * 60) { const h = Math.floor(m / 60), r = m % 60; return r ? `${h} sa ${r} dk` : `${h} sa` }
  const d = Math.floor(m / 1440), h = Math.round((m % 1440) / 60);
  return h ? `${d} gün ${h} sa` : `${d} gün`;
}

export function deliveryInfo(j: Job, now = Date.now()): DeliveryInfo {
  const due = new Date(j.promisedAt).getTime(), start = new Date(j.createdAt).getTime();
  const minutesLeft = (due - now) / 60000;
  const progress = Math.max(0, Math.min(1, (now - start) / Math.max(1, due - start)));
  if (closed(j)) {
    const late = j.deliveredAt && new Date(j.deliveredAt).getTime() > due + 30 * 60000;
    return { tone: 'closed', label: j.status === 'İptal' ? 'İptal' : late ? 'Geç teslim edildi' : 'Teslim edildi', minutesLeft, progress };
  }
  if (j.status === 'Teslime hazır') return { tone: 'ready', label: 'Araç hazır', minutesLeft, progress };
  if (minutesLeft < 0) return { tone: 'late', label: `${duration(minutesLeft)} gecikti`, minutesLeft, progress };
  // Kalan süre azsa ya da sürenin çoğu geçtiği halde iş hâlâ erken aşamadaysa risk vardır.
  if (minutesLeft <= RISK_MINUTES || (progress >= 0.8 && early.has(j.status))) return { tone: 'risk', label: `${duration(minutesLeft)} kaldı`, minutesLeft, progress };
  if (today(new Date(due)) === today(new Date(now))) return { tone: 'today', label: `Bugün · ${duration(minutesLeft)} kaldı`, minutesLeft, progress };
  return { tone: 'ok', label: `${duration(minutesLeft)} kaldı`, minutesLeft, progress };
}

/** Listelerde dikkat isteyen önce: acil+geciken, geciken, acil, riskli, sonra teslim saatine göre. */
export function urgencyRank(j: Job, now = Date.now()) {
  const t = deliveryInfo(j, now).tone;
  const base = { late: 0, risk: 2, today: 3, ok: 4, ready: 5, closed: 6 }[t];
  return isUrgent(j) && !closed(j) ? Math.min(base, t === 'late' ? -1 : 1) : base;
}
export const byUrgency = (now = Date.now()) => (a: Job, b: Job) => urgencyRank(a, now) - urgencyRank(b, now) || a.promisedAt.localeCompare(b.promisedAt);

/** Kart/satır çerçevesi için sınıf adları. */
export function frameClass(j: Job, now = Date.now()) {
  const t = deliveryInfo(j, now).tone;
  return ['job-frame', `frame-${t}`, isUrgent(j) && !closed(j) ? 'frame-urgent' : ''].filter(Boolean).join(' ');
}

export interface DeliveryCounts { late: number; risk: number; urgent: number; dueToday: number; ready: number }
export function deliveryCounts(jobs: Job[], now = Date.now()): DeliveryCounts {
  const open = jobs.filter(j => !closed(j));
  const infos = open.map(j => deliveryInfo(j, now));
  return {
    late: infos.filter(i => i.tone === 'late').length,
    risk: infos.filter(i => i.tone === 'risk').length,
    urgent: open.filter(isUrgent).length,
    dueToday: open.filter(j => inProgress(j) && today(new Date(j.promisedAt)) === today(new Date(now))).length,
    ready: infos.filter(i => i.tone === 'ready').length,
  };
}

/* ───────── Tahmini teslim önerisi ───────── */

const TR_OFFSET = 3 * 60; // Türkiye UTC+3, yaz saati yok
const trParts = (d: Date) => { const local = new Date(d.getTime() + TR_OFFSET * 60000).toISOString(); return { day: local.slice(0, 10), min: Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)) } };
const fromTr = (day: string, min: number) => new Date(`${day}T00:00:00+03:00`).getTime() + min * 60000;

/** Mesai saatleri, öğle arası ve çalışma günleri içinde `work` dakikalık atölye süresi ekler. */
export function addWorkingMinutes(settings: Pick<Settings, 'workStart' | 'workEnd' | 'breakStart' | 'breakEnd' | 'workDays'>, from: Date, work: number): Date {
  const ws = minutes(settings.workStart), we = minutes(settings.workEnd), bs = minutes(settings.breakStart), be = minutes(settings.breakEnd);
  if (!Number.isFinite(work) || work < 0 || !settings.workDays.length || !(ws < we && ws <= bs && bs < be && be <= we) || we - ws <= be - bs) throw new Error('Geçersiz çalışma süresi veya mesai düzeni.');
  let { day, min } = trParts(from); let left = work;
  if (from.getUTCSeconds() || from.getUTCMilliseconds()) min += 1;
  for (let guard = 0; guard < 3660; guard++) {
    if (!settings.workDays.includes(weekday(day)) || min >= we) { day = addDays(day, 1); min = ws; continue; }
    if (min < ws) min = ws;
    if (min >= bs && min < be) min = be;
    const segmentEnd = min < bs ? bs : we;
    const take = Math.min(left, segmentEnd - min);
    min += take; left -= take;
    if (left <= 0) return new Date(fromTr(day, min));
  }
  throw new Error('Teslim süresi hesaplama sınırını aşıyor.');
}

export interface PromiseInput { serviceId: string; technicianId?: string; priority?: JobPriority; extraMinutes?: number; excludeJobId?: string }
export interface PromiseSuggestion { at: string; workMinutes: number; queue: number; reason: string }

/**
 * Hizmet süresi + teknisyenin önündeki açık işler + kabul/son kontrol payı.
 * Öncelikli iş, devam eden çalışmaları ve diğer öncelikli işleri hesaba katar. Sonuç 15 dakikaya yukarı yuvarlanır.
 */
export function suggestPromise(state: State, input: PromiseInput, clock = new Date()): PromiseSuggestion {
  const service = state.settings.services.find(s => s.id === input.serviceId);
  const base = service?.duration ?? 60;
  const urgent = input.priority === 'Acil';
  const ahead = input.technicianId ? state.jobs.filter(j =>
    j.id !== input.excludeJobId && j.technicianId === input.technicianId && inProgress(j) &&
    (!urgent || isUrgent(j) || ['İnceleniyor', 'İşlemde', 'Son kontrol'].includes(j.status))
  ) : [];
  const queueMinutes = Math.min(ahead.reduce((sum, j) => sum + Math.round((state.settings.services.find(s => s.id === j.serviceId)?.duration ?? 60) * 0.5), 0), 6 * 60);
  const buffer = 45;
  const work = base + queueMinutes + buffer + Math.max(0, input.extraMinutes ?? 0);
  const at = addWorkingMinutes(state.settings, clock, work);
  const rounded = new Date(Math.ceil(at.getTime() / (15 * 60000)) * 15 * 60000);
  const parts = [`${service?.name ?? 'Hizmet'} ${base} dk`];
  if (queueMinutes) parts.push(`sıradaki ${ahead.length} iş için ${queueMinutes} dk`);
  parts.push(`kabul ve son kontrol payı ${buffer} dk`);
  return { at: addWorkingMinutes(state.settings, rounded, 0).toISOString(), workMinutes: work, queue: ahead.length, reason: parts.join(' + ') + ' (mesai saatleri içinde)' };
}
