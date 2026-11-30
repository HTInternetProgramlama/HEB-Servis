import type { Vehicle } from '@/lib/types';
import { warrantyStatus } from '@/lib/warranty';
import { today, km } from '@/lib/format';
const colors: Record<string,string> = { beyaz:'#fff', siyah:'#222', gri:'#92979d', gümüş:'#c1c7cc', mavi:'#356eaa', kırmızı:'#b83332', yeşil:'#4a7953', sarı:'#dfbd42', bej:'#d5c6ab', kahverengi:'#856344', turuncu:'#ca6d30' };
export function VehicleInfo({ vehicle:v }: { vehicle:Vehicle }) {
 const warranty=warrantyStatus(v,today());
 return <div className="small vehicle-info" style={{display:'grid',gap:6,minWidth:0}}>
 <span className="vi-specs">{v.fuel} · {v.transmission} · {km(v.km)}</span>
 <span style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}><i aria-hidden="true" style={{display:'inline-block',width:10,height:10,borderRadius:'50%',border:'1px solid var(--line-strong)',background:colors[v.color.trim().toLocaleLowerCase('tr')] ?? 'var(--surface-3)'}}/>{v.color || 'Renk belirtilmedi'}<span className={'tag '+(warranty.status==='Garantide'?'green':'muted')}>{warranty.status}</span></span>
 </div>;
}
