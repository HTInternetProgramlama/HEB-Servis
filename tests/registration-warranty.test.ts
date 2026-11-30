import test from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import { registerCustomerWithVehicle, addVehicle, updateVehicle, type CustomerInput } from '../lib/rules';
import { warrantyStatus } from '../lib/warranty';
import { collect, registerCustomerWithVehicle as registerCommand } from '../lib/commands';
import { validCommand } from '../lib/server/validation';
import { flattenState } from '../lib/server/repository';
import type { Actor } from '../lib/types';
const actor:Actor={userId:'u-admin',name:'Admin',role:'admin'};
const customer:CustomerInput={kind:'Bireysel',name:'Deniz Yeni',phone:'0500 800 99 88',email:'deniz@kayit.test',address:'',taxNo:'',preference:'Telefon',consent:true};
const vehicle={plate:'58 YEN 999',brand:'Fiat',model:'Egea',year:2022,km:10000,vin:'',fuel:'Benzin' as const,transmission:'Manuel' as const,color:'Beyaz',warrantyUntil:'2027-12-31',warrantyKm:100000};
test('birleşik kayıt: tek komut, sunucunun müşteri kimliği ve girdi değişmezliği',()=>{
 const s=seed();const snapshot=structuredClone(s);const next=registerCustomerWithVehicle(s,actor,customer,vehicle);
 assert.equal(next.customers.length,s.customers.length+1);assert.equal(next.vehicles.length,s.vehicles.length+1);
 assert.equal(next.vehicles.at(-1)!.customerId,next.customers.at(-1)!.id);assert.deepEqual(s,snapshot);
 const commands=collect((st,a)=>registerCommand(st,a,customer,vehicle),s,actor);
 assert.equal(commands.length,1);assert.equal(commands[0].name,'registerCustomerWithVehicle');assert.ok(validCommand(commands[0]));
 assert.equal(validCommand({name:'registerCustomerWithVehicle',args:[customer,{...vehicle,customerId:'forged'}]}),false);
});
test('birleşik kayıt: telefon veya plaka çakışması ve yetki hatası hiçbir kayıt eklemez',()=>{
 const s=seed();const snapshot=structuredClone(s);
 assert.throws(()=>registerCustomerWithVehicle(s,actor,{...customer,phone:s.customers[0].phone},vehicle),/telefon/);
 assert.deepEqual(s,snapshot);
 assert.throws(()=>registerCustomerWithVehicle(s,actor,customer,{...vehicle,plate:s.vehicles[0].plate}),/plaka/);
 assert.deepEqual(s,snapshot);
 assert.throws(()=>registerCustomerWithVehicle(s,{...actor,role:'technician'},customer,vehicle),/yetkiniz/);
 assert.deepEqual(s,snapshot);
});
test('garanti: boş, tarih/km, sınır günü, limit km ve önce dolan koşul',()=>{
 assert.deepEqual(warrantyStatus({km:100},'2026-12-01'),{status:'Bilinmiyor',daysLeft:null,kmLeft:null});
 assert.equal(warrantyStatus({...vehicle,warrantyUntil:'2026-12-01'},'2026-12-01').status,'Garantide');
 assert.equal(warrantyStatus({...vehicle,warrantyUntil:'2026-11-30'},'2026-12-01').status,'Garanti bitti');
 assert.equal(warrantyStatus({...vehicle,km:vehicle.warrantyKm},'2026-12-01').status,'Garanti bitti');
 assert.deepEqual(warrantyStatus({km:100,warrantyKm:200,warrantyUntil:'2026-12-11'},'2026-12-01'),{status:'Garantide',daysLeft:10,kmLeft:100});
 assert.equal(warrantyStatus({km:0,warrantyKm:0},'2026-12-01').status,'Garanti bitti');
 assert.equal(warrantyStatus({km:0,warrantyUntil:'2026-02-30'},'2026-12-01').status,'Bilinmiyor');
});
test('garanti: kural/API doğrulaması ve repository alanları',()=>{
 const s=seed();const input={...vehicle,customerId:s.customers[0].id};
 for(const bad of [{warrantyUntil:'2026-02-30'},{warrantyKm:-1},{warrantyKm:1.5},{warrantyKm:2147483648}]){
  assert.throws(()=>addVehicle(s,actor,{...input,...bad}),/garanti/i);
  assert.equal(validCommand({name:'addVehicle',args:[{...input,...bad}]}),false);
 }
 const next=addVehicle(s,actor,input);const row=flattenState(next).vehicles.at(-1)!;
 assert.equal(row.warranty_until,vehicle.warrantyUntil);assert.equal(row.warranty_km,vehicle.warrantyKm);
 const cleared=updateVehicle(next,actor,next.vehicles.at(-1)!.id,{...input,warrantyUntil:undefined,warrantyKm:undefined});
 assert.equal(flattenState(cleared).vehicles.at(-1)!.warranty_until,null);
 assert.equal(flattenState(cleared).vehicles.at(-1)!.warranty_km,null);
});
