import { inspectionPending, type State, type MotivationMetric, type DevelopmentGoal } from './types';
import { today } from './format';
import { isOnTime } from './technician-performance';
export const metricLabels: Record<MotivationMetric, string> = { onTime: 'Zamanında teslim (%)', findings: 'Bulgu sayısı', photoRate: 'Fotoğraflı bulgu (%)', deliveries: 'Teslim sayısı' };
export function motivationMetrics(s: State, technicianId: string, start: number, end: number) {
  const jobs = s.jobs.filter(j => j.technicianId === technicianId);
  const delivered = jobs.filter(j => j.status === 'Teslim edildi' && Date.parse(j.deliveredAt ?? '') >= start && Date.parse(j.deliveredAt ?? '') <= end);
  const findings = jobs.filter(j => j.status !== 'İptal').flatMap(j => j.inspections).filter(i => !inspectionPending(i) && Date.parse(i.at) >= start && Date.parse(i.at) <= end);
  return { deliveries: delivered.length, onTime: delivered.length ? delivered.filter(isOnTime).length / delivered.length * 100 : 0, findings: findings.length, photoRate: findings.length ? findings.filter(i => i.photoPath).length / findings.length * 100 : 0 };
}
export function specialties(s: State, technicianId: string, clock = new Date()) {
  return s.settings.services.flatMap(sv => {
    const count = s.jobs.filter(j => j.technicianId === technicianId && j.serviceId === sv.id && j.status === 'Teslim edildi' && Date.parse(j.deliveredAt ?? '') <= clock.getTime()).length;
    return count >= 5 ? [`${sv.name} ${count >= 10 ? 'kıdemli uzmanı' : 'uzmanı'}`] : [];
  });
}
export interface GoalProgress { goal: DevelopmentGoal; current: number; progress: number; achieved: boolean; expired: boolean; previous: number; delta: number }
export function developmentProgress(s: State, technicianId: string, clock = new Date()): GoalProgress[] {
  return (s.settings.motivation?.goals[technicianId] ?? []).map(goal => {
    const end = Math.min(clock.getTime(), Date.parse(`${goal.deadline}T23:59:59.999+03:00`));
    const start = Date.parse(goal.createdAt);
    const value = motivationMetrics(s, technicianId, start, end)[goal.metric];
    const day = today(clock), monthStart = Date.parse(`${day.slice(0, 7)}-01T00:00:00+03:00`);
    const previousAnchor = new Date(monthStart - 86400000);
    const previousStart = Date.parse(`${today(previousAnchor).slice(0, 7)}-01T00:00:00+03:00`);
    const previous = motivationMetrics(s, technicianId, previousStart, monthStart - 1)[goal.metric];
    return { goal, current: value, previous, delta: value - previous, progress: Math.min(100, value / goal.target * 100), achieved: value >= goal.target, expired: today(clock) > goal.deadline };
  });
}
export function teamProgress(s: State, clock = new Date()) {
  const goal = s.settings.motivation?.team;
  if (!goal) return null;
  const start = Date.parse(`${goal.month}-01T00:00:00+03:00`);
  const [year, month] = goal.month.split('-').map(Number);
  const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  const end = Math.min(clock.getTime(), Date.parse(`${next}-01T00:00:00+03:00`) - 1);
  const jobs = s.jobs.filter(j => j.status === 'Teslim edildi' && Date.parse(j.deliveredAt ?? '') >= start && Date.parse(j.deliveredAt ?? '') <= end);
  const current = jobs.length ? jobs.filter(isOnTime).length / jobs.length * 100 : 0;
  return { ...goal, current, deliveries: jobs.length, achieved: jobs.length > 0 && current >= goal.target };
}
export interface MotivationView { team: ReturnType<typeof teamProgress>; ownGoals: GoalProgress[]; counts: Record<string, { customer: number; peer: number }>; specialties: Record<string, string[]> }
export function motivationView(s: State, ownId?: string, clock = new Date()): MotivationView {
  const ids = s.users.filter(u => u.role === 'technician').map(u => u.id);
  return { team: teamProgress(s, clock), ownGoals: ownId ? developmentProgress(s, ownId, clock) : [],
    counts: Object.fromEntries(ids.map(id => [id, { customer: (s.recognitions ?? []).filter(r => r.technicianId === id && r.kind === 'customer').length, peer: (s.recognitions ?? []).filter(r => r.technicianId === id && r.kind === 'peer').length }])),
    specialties: Object.fromEntries(ids.map(id => [id, specialties(s, id, clock)])) };
}
