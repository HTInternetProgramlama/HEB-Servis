import { minutes, hhmm, weekday, today } from './format';
import type { State } from './types';
export interface DayLoad { limit:number; used:number; left:number; full:boolean }
export function dayLoad(state: State, date: string): DayLoad {
 if(state.capacityView?.loads[date])return state.capacityView.loads[date];
 const limit=state.settings.dailyCapacity ?? 12;
 const used=state.appointments.filter(a=>a.date===date&&!['İptal','Gelmedi'].includes(a.status)).length + state.jobs.filter(j=>!j.appointmentId&&today(new Date(j.createdAt))===date).length;
 return {limit,used,left:Math.max(0,limit-used),full:used>=limit};
}
export function resourceFree(state:State,date:string,time:string,duration:number,resourceId:string,excludeId?:string) {
 const bookings=state.capacityView?.bookings ?? state.appointments.filter(a=>a.id!==excludeId&&['Bekliyor','Onaylı','Geldi','İş emri açıldı'].includes(a.status));
 const start=minutes(time),end=start+duration;
 return state.settings.resources.some(r=>r.id===resourceId&&r.active)&&!bookings.some(a=>a.date===date&&a.resourceId===resourceId&&start<minutes(a.time)+a.duration&&minutes(a.time)<end);
}
export function freeSlots(state:State,date:string,duration:number):{time:string;free:number}[] {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!state.settings.workDays.includes(weekday(date))||!Number.isFinite(duration)||duration<15||duration>480)return [];
 const s=state.settings,result:{time:string;free:number}[]=[];
 for(let m=minutes(s.workStart);m+duration<=minutes(s.workEnd);m+=30){
  if(m<minutes(s.breakEnd)&&m+duration>minutes(s.breakStart))continue;
  const time=hhmm(m),free=s.resources.filter(r=>r.active&&resourceFree(state,date,time,duration,r.id)).length;
  if(free)result.push({time,free});
 }
 return result;
}
