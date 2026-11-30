import type { Vehicle } from './types';
import { daysBetween } from './format';
export const validWarrantyDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
export function warrantyStatus(vehicle: Pick<Vehicle, 'km'|'warrantyUntil'|'warrantyKm'>, day: string): { status: 'Garantide'|'Garanti bitti'|'Bilinmiyor'; daysLeft: number|null; kmLeft: number|null } {
 const daysLeft = validWarrantyDate(vehicle.warrantyUntil) && validWarrantyDate(day) ? daysBetween(day, vehicle.warrantyUntil) : null;
 const kmLeft = Number.isInteger(vehicle.warrantyKm) && vehicle.warrantyKm! >= 0 ? vehicle.warrantyKm! - vehicle.km : null;
 const status = daysLeft === null && kmLeft === null ? 'Bilinmiyor' : (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0) ? 'Garanti bitti' : 'Garantide';
 return { status, daysLeft, kmLeft };
}
