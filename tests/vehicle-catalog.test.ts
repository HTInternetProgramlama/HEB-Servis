import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleBaseModel, vehicleCatalogKey, vehicleModelOptions, vehicleModels, vehicleOptions, vehicleVariants } from '../lib/vehicle-catalog';
import { findVehicleMedia } from '../lib/vehicle-media';
import { seed } from '../lib/seed';
import { addVehicle, updateVehicle } from '../lib/rules';

test('markaya bağlı model önerileri motor seçenekleri ve eski model adlarını birlikte içerir', () => {
  for (const brand of ['Volkswagen', 'VW', ' volkswagen ']) {
    const options = vehicleModelOptions(brand);
    for (const model of ['Golf', 'Golf 1.4 TSI', 'Golf 1.6 TDI', 'Passat 1.5 TSI']) assert.ok(options.includes(model));
    assert.ok(!options.includes('Clio 1.5 dCi'));
  }
  assert.ok(vehicleModelOptions('Renault').includes('Megane 1.5 dCi'));
  assert.ok(vehicleModelOptions('Fiat').includes('Egea 1.6 Multijet'));
  assert.ok(vehicleModelOptions('Toyota').includes('Corolla 1.8 Hybrid'));
  assert.ok(vehicleModelOptions('BMW').includes('320i'));
  assert.ok(vehicleModelOptions('Mercedes').includes('C 180'));
});

test('özel kayıtlar kendi markasında önerilir; katalog kayıtlara bağlı kalmaz', () => {
  const records = [{ brand: 'VW', model: 'Golf 1.4 TSI Highline' }, { brand: 'Özel marka', model: 'Özel model' }];
  assert.ok(vehicleModelOptions('Volkswagen', records).includes(records[0].model));
  assert.deepEqual(vehicleModelOptions('Özel marka', records), ['Özel model']);
  assert.deepEqual(vehicleModelOptions('', records), []);
  assert.deepEqual(vehicleModelOptions('Bilinmeyen'), []);
  assert.equal(vehicleOptions([' Golf ', 'golf', '', '  ']).length, 1);
  assert.equal(vehicleCatalogKey('1,4 TSI'), vehicleCatalogKey('1.4 TSI'));
});

test('katalog seçenekleri alan sınırına sığar ve her motor tanımlı bir modele bağlıdır', () => {
  for (const [brand, models] of Object.entries(vehicleVariants)) {
    assert.ok(vehicleModels[brand], brand);
    for (const model of Object.keys(models)) assert.ok(vehicleModels[brand].includes(model), `${brand} ${model}`);
    for (const option of vehicleModelOptions(brand)) assert.ok(option.length <= 40, `${brand} ${option}`);
  }
});

test('motor eklenmiş model görselinde marka, kasa ve yıl sınırları korunur', () => {
  assert.equal(vehicleBaseModel('VW', 'Golf 1,4 TSI'), 'Golf');
  assert.equal(findVehicleMedia({ brand: 'VW', model: 'Golf 1.4 TSI', year: 2020 })?.id, 'golf-8');
  assert.equal(findVehicleMedia({ brand: 'Renault', model: 'Megane 1.5 dCi', year: 2022 })?.id, 'megane-4');
  assert.equal(findVehicleMedia({ brand: 'VW', model: 'Golf 1.4 TSI', year: 2017 }), undefined);
  assert.equal(findVehicleMedia({ brand: 'Fiat', model: 'Egea Cross', year: 2021 }), undefined);
  assert.equal(findVehicleMedia({ brand: 'Toyota', model: 'C-HR+', year: 2022 }), undefined);
  assert.equal(findVehicleMedia({ brand: 'Renault', model: 'Golf 1.4 TSI', year: 2020 }), undefined);
});

test('motor bilgisi kayıt ve düzenlemede korunur; eski araçlara kendiliğinden eklenmez', () => {
  const initial = seed();
  const actor = { userId: 'u-admin', name: 'Yönetici', role: 'admin' as const };
  const input = { customerId: 'c1', plate: '34 KTL 901', brand: 'Volkswagen', model: 'Golf 1.4 TSI', year: 2017, km: 90000, vin: '', fuel: 'Benzin' as const, transmission: 'Otomatik' as const, color: 'Gri' };
  const created = addVehicle(initial, actor, input);
  const vehicle = created.vehicles.at(-1)!;
  assert.equal(vehicle.model, input.model);
  assert.deepEqual(created.vehicles.slice(0, -1), initial.vehicles);
  const updated = updateVehicle(created, actor, vehicle.id, { ...input, model: 'Golf 1.4 TSI Highline' });
  assert.equal(updated.vehicles.at(-1)!.model, 'Golf 1.4 TSI Highline');
});
