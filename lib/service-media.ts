import type { Actor, State } from './types';
import { inspectionShared } from './types';

export const mediaCategories = ['Kabul', 'Kontrol', 'Onarım', 'Son kontrol', 'Diğer'] as const;
export type MediaCategory = typeof mediaCategories[number];
export interface PhotoAnalysis {
  summary: string; observations: string[]; possibilities: string[]; checks: string[]; limitations: string[];
  urgency: 'Normal' | 'Öncelikli kontrol' | 'Güvenlik kontrolü gerekli';
  at: string; engine: string;
}
export interface ServiceMedia {
  id: string; vehicleId: string; jobId?: string; inspectionId?: string; path: string; caption: string;
  category: MediaCategory; customerVisible: boolean; origin: 'Servis fotoğrafı' | 'Temsili örnek';
  attribution: string; at: string; by: string; analysis?: PhotoAnalysis; url?: string;
}
export function canReadMedia(s: State, a: Actor, media: Pick<ServiceMedia, 'vehicleId' | 'jobId' | 'inspectionId' | 'customerVisible'>) {
  const vehicle = s.vehicles.find(v => v.id === media.vehicleId);
  if (!vehicle) return false;
  const job = s.jobs.find(j => j.id === media.jobId);
  if (media.jobId && (!job || job.vehicleId !== media.vehicleId)) return false;
  const finding = job?.inspections.find(i => i.id === media.inspectionId);
  if (media.inspectionId && !finding) return false;
  if (a.role === 'customer') return vehicle.customerId === a.customerId && (finding ? inspectionShared(finding) : media.customerVisible);
  if (a.role === 'technician') return !!job && job.technicianId === a.userId;
  return a.role === 'admin' || a.role === 'advisor';
}
export function canUploadMedia(s: State, a: Actor, media: Pick<ServiceMedia, 'vehicleId' | 'jobId' | 'inspectionId'>) {
  if (a.role === 'customer' || !canReadMedia(s, a, { ...media, customerVisible: false })) return false;
  return !media.jobId || !['Teslim edildi', 'İptal'].includes(s.jobs.find(j => j.id === media.jobId)!.status);
}
