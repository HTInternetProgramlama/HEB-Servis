import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {findVehicleMedia,vehicleImage,vehicleMedia} from '../lib/vehicle-media';

test('görsel doğru marka, model ve yıl aralığıyla eşleşir',()=>{
 assert.equal(findVehicleMedia({brand:'Volkswagen',model:'Golf',year:2020})?.id,'golf-8');
 assert.equal(findVehicleMedia({brand:'Renault',model:'Mégane',year:2022})?.id,'megane-4');
 assert.equal(findVehicleMedia({brand:'Fiat',model:'Egea',year:2021})?.id,'egea-sedan');
 assert.equal(findVehicleMedia({brand:' Renault ',model:' CLIO ',year:2022})?.id,'clio-5');
});
test('bilinmeyen model, yanlış marka veya farklı nesil yerine farklı çizim atanmaz',()=>{
 assert.equal(findVehicleMedia({brand:'Renault',model:'Golf',year:2020}),undefined);
 assert.equal(findVehicleMedia({brand:'Volkswagen',model:'Golf',year:2005}),undefined);
 assert.equal(findVehicleMedia({brand:'Renault',model:'Clio',year:2017}),undefined);
 assert.equal(findVehicleMedia({brand:'Fiat',model:'Egea Cross',year:2021}),undefined);
});
test('her model kendi dosyasına eşlenir ve dosyası yereldedir',()=>{
 assert.equal(new Set(vehicleMedia.map(m=>m.src)).size,vehicleMedia.length);
 for(const media of vehicleMedia)assert.ok(existsSync('public'+media.src),media.src);
 assert.equal(findVehicleMedia({brand:'Toyota',model:'Corolla',year:2019})?.id,'corolla-e210');
});
test('eşleşmeyen modelde markasız genel çizim gösterilir',()=>{
 const sedan=vehicleImage({brand:'Honda',model:'Civic',year:2020});
 assert.equal(sedan.generic,true); assert.ok(sedan.src.includes('generic-sedan')); assert.ok(existsSync('public'+sedan.src));
 const suv=vehicleImage({brand:'Nissan',model:'Qashqai',year:2020});
 assert.ok(suv.src.includes('generic-suv')); assert.ok(existsSync('public'+suv.src));
 assert.equal(vehicleImage({brand:'Volkswagen',model:'Golf',year:2021}).generic,false);
});

test('yeni çizimler model takma adları ve yıl sınırlarıyla eşleşir',()=>{
 const cases = [
  {brand:'Nissan',models:['Qashqai','Qashqai 3','Qashqai III','Qashqai J12'],from:2021,to:2026,id:'qashqai-3'},
  {brand:'Toyota',models:['C-HR','C HR','CHR'],from:2016,to:2023,id:'c-hr-1'},
  {brand:'Hyundai',models:['Tucson','Tucson 4','Tucson IV','Tucson NX4'],from:2021,to:2026,id:'tucson-4'},
  {brand:'Fiat',models:['Doblò','Doblo Combi','Doblo Panorama'],from:2015,to:2022,id:'doblo-2'},
  {brand:'Renault',models:['Taliant'],from:2021,to:2026,id:'taliant'},
  {brand:'VW',models:['Passat','Passat B8','Passat Sedan'],from:2015,to:2023,id:'passat-b8'},
 ];
 for(const c of cases) for(const model of c.models){
  for(const year of [c.from,c.to]){
   const vehicle={brand:c.brand,model,year};
   assert.equal(findVehicleMedia(vehicle)?.id,c.id,`${c.brand} ${model} ${year}`);
   assert.equal(vehicleImage(vehicle).generic,false);
  }
  for(const year of [c.from-1,c.to+1])assert.equal(findVehicleMedia({brand:c.brand,model,year}),undefined);
  assert.equal(findVehicleMedia({brand:'Yanlış marka',model,year:c.from}),undefined);
 }
 assert.equal(findVehicleMedia({brand:'Volkswagen',model:'Passat Variant',year:2020}),undefined);
 assert.equal(findVehicleMedia({brand:'Toyota',model:'C-HR+',year:2022}),undefined);
});
