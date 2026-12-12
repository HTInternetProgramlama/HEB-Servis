import { deliveryInfo, isUrgent } from './delivery';
import { today, daysBetween } from './format';
import { inspectionPending, type Job, type State, type TechnicianBadge } from './types';

export const performancePeriods = ['month', '30days', 'quarter', 'all'] as const;
export type PerformancePeriod = typeof performancePeriods[number];
export const periodLabels: Record<PerformancePeriod, string> = { month: 'Bu ay', '30days': 'Son 30 gün', quarter: 'Bu çeyrek', all: 'Tümü' };
export const scoreFormula = 'Teslim: min(iş / 25, 1) × 30 + zamanında oran × 30 + (ziyaret ortalaması / 5) × 20 + min(bulgu / 20, 1) × 10 + acil zamanında oran × 10. Veri olmayan bileşen 0 puan; toplam 100. İş yükü puana dahil değildir.';
export interface ScorePart { key: string; label: string; points: number; max: number }
export interface Standing { id: string; name: string; rank: number; score: number; onTimeRate: number | null; badges: Partial<Record<TechnicianBadge, number>> }
export interface TechnicianPerformance extends Standing {
  delivered: number; onTime: number; reviewAverage: number | null; reviews: number; fiveStars: number;
  findings: number; photos: number; urgentDelivered: number; urgentOnTime: number; workload: number;
  longestStreak: number; currentStreak: number; nextMilestone: number; remaining: number;
  lastAwardDays: number | null; parts: ScorePart[];
}
export interface MonthWinner { month: string; id: string; name: string; score: number }
export interface TechnicianOverview {
  periods: Record<PerformancePeriod, { standings: Standing[]; own: TechnicianPerformance | null }>;
  winners: MonthWinner[];
}

export function periodStart(period: PerformancePeriod, clock: Date): number {
  const day = today(clock);
  if (period === 'all') return -Infinity;
  if (period === '30days') return clock.getTime() - 30 * 86400000;
  const month = period === 'quarter' ? Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1 : Number(day.slice(5, 7));
  return new Date(`${day.slice(0, 4)}-${String(month).padStart(2, '0')}-01T00:00:00+03:00`).getTime();
}
export function isOnTime(job: Job): boolean {
  return job.status === 'Teslim edildi' && Number.isFinite(Date.parse(job.deliveredAt ?? '')) && Number.isFinite(Date.parse(job.promisedAt)) && deliveryInfo(job, 0).label === 'Teslim edildi';
}
export function technicianPerformance(state: State, period: PerformancePeriod, clock = new Date(), startOverride?: number): TechnicianPerformance[] {
  const start = startOverride ?? periodStart(period, clock), end = clock.getTime();
  const inPeriod = (iso: string) => Date.parse(iso) >= start && Date.parse(iso) <= end;
  const rows = state.users.filter(u => u.role === 'technician').map(u => {
    const jobs = state.jobs.filter(j => j.technicianId === u.id);
    const delivered = jobs.filter(j => j.status === 'Teslim edildi' && !!j.deliveredAt && inPeriod(j.deliveredAt)).sort((a, b) => Date.parse(a.deliveredAt!) - Date.parse(b.deliveredAt!) || a.id.localeCompare(b.id));
    const ids = new Set(delivered.map(j => j.id));
    // A customer-level score (empty jobId) cannot be attributed to a technician.
    const reviews = state.evaluations.filter(e => ids.has(e.jobId) && inPeriod(e.at));
    const averages = reviews.map(e => (e.punctuality + e.payment + e.communication) / 3);
    const average = averages.length ? averages.reduce((a, b) => a + b, 0) / averages.length : null;
    const findings = jobs.filter(j => j.status !== 'İptal').flatMap(j => j.inspections).filter(i => !inspectionPending(i) && inPeriod(i.at));
    const onTime = delivered.filter(isOnTime).length, rate = delivered.length ? onTime / delivered.length : null;
    const urgent = delivered.filter(isUrgent), urgentOnTime = urgent.filter(isOnTime).length;
    let currentStreak = 0, longestStreak = 0;
    for (const job of delivered) { currentStreak = isOnTime(job) ? currentStreak + 1 : 0; longestStreak = Math.max(longestStreak, currentStreak); }
    const nextMilestone = [25, 50, 100].find(n => n > delivered.length) ?? (Math.floor(delivered.length / 100) + 1) * 100;
    const awards = (state.technicianAwards ?? []).filter(a => a.technicianId === u.id && inPeriod(a.at));
    const badges: Standing['badges'] = {};
    for (const award of awards) badges[award.badge] = (badges[award.badge] ?? 0) + 1;
    const lastAward = (state.technicianAwards ?? []).filter(a => a.technicianId === u.id && Date.parse(a.at) <= end).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    const parts: ScorePart[] = [
      { key: 'delivery', label: 'Teslim', points: Math.min(delivered.length / 25, 1) * 30, max: 30 },
      { key: 'onTime', label: 'Zamanında', points: (rate ?? 0) * 30, max: 30 },
      { key: 'review', label: 'Ziyaret puanı', points: (average ?? 0) / 5 * 20, max: 20 },
      { key: 'findings', label: 'Kayıtlı bulgu', points: Math.min(findings.length / 20, 1) * 10, max: 10 },
      { key: 'urgent', label: 'Acil teslim', points: urgent.length ? urgentOnTime / urgent.length * 10 : 0, max: 10 },
    ];
    return { id: u.id, name: u.name, rank: 0, score: Math.round(parts.reduce((sum, p) => sum + p.points, 0) * 10) / 10, onTimeRate: rate, badges,
      delivered: delivered.length, onTime, reviewAverage: average, reviews: reviews.length, fiveStars: averages.filter(n => n === 5).length,
      findings: findings.length, photos: findings.filter(i => !!i.photoPath).length, urgentDelivered: urgent.length, urgentOnTime,
      workload: jobs.filter(j => !['Teslim edildi', 'İptal'].includes(j.status) && Date.parse(j.createdAt) <= end).length,
      longestStreak, currentStreak, nextMilestone, remaining: nextMilestone - delivered.length, lastAwardDays: lastAward ? daysBetween(today(new Date(lastAward.at)), today(clock)) : null, parts };
  });
  return rows.sort((a, b) => b.score - a.score || (b.onTimeRate ?? -1) - (a.onTimeRate ?? -1) || a.id.localeCompare(b.id)).map((row, i) => ({ ...row, rank: i + 1 }));
}
/** Only aggregates leave the server. Never include jobs, evaluation text, customers or money. */
export function technicianOverview(state: State, ownId: string, clock = new Date()): TechnicianOverview {
  const periods = Object.fromEntries(performancePeriods.map(period => {
    const rows = technicianPerformance(state, period, clock);
    return [period, { standings: rows.map(({ id, name, rank, score, onTimeRate, badges }) => ({ id, name, rank, score, onTimeRate: id === ownId ? onTimeRate : null, badges })), own: rows.find(r => r.id === ownId) ?? null }];
  })) as TechnicianOverview['periods'];
  const winners: MonthWinner[] = [];
  const day = today(clock), year = Number(day.slice(0, 4)), month = Number(day.slice(5, 7));
  for (let offset = 0; offset <= 6; offset++) {
    const anchor = new Date(Date.UTC(year, month - 1 - offset, 15));
    const key = anchor.toISOString().slice(0, 7);
    const start = Date.parse(`${key}-01T00:00:00+03:00`);
    const next = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
    const end = offset === 0 ? clock : new Date(Date.parse(`${next}-01T00:00:00+03:00`) - 1);
    const winner = technicianPerformance(state, 'month', end, start).find(r => r.delivered > 0);
    if (winner) winners.push({ month: key, id: winner.id, name: winner.name, score: winner.score });
  }
  return { periods, winners };
}
