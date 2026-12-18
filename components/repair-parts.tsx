import type {Inspection} from '@/lib/types';
import {qtyText} from '@/lib/format';

export function RepairParts({parts}:{parts?:NonNullable<Inspection['repair']>['parts']}){
  if(!parts?.length)return null;
  return <div><strong>Kullanılan parçalar:</strong><ul>{parts.map(part=><li key={part.itemId}>{part.name}{part.code?` (${part.code})`:''} — {qtyText(part.quantity)} {part.unit}</li>)}</ul></div>;
}
