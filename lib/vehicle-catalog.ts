export const vehicleModels: Readonly<Record<string, readonly string[]>> = {
  'Alfa Romeo': ['147', '156', '159', 'Giulietta', 'Giulia', 'MiTo', 'Stelvio', 'Tonale'],
  Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'Q2', 'Q3', 'Q5', 'Q7'],
  BMW: ['1 Serisi', '2 Serisi', '3 Serisi', '4 Serisi', '5 Serisi', 'X1', 'X2', 'X3', 'X5'],
  BYD: ['Atto 3', 'Dolphin', 'Seal', 'Seal U'],
  Chevrolet: ['Aveo', 'Cruze', 'Captiva', 'Lacetti', 'Spark'],
  Citroën: ['C3', 'C3 Aircross', 'C4', 'C4 X', 'C5 Aircross', 'Berlingo'],
  CUPRA: ['Leon', 'Formentor', 'Born', 'Ateca'],
  Dacia: ['Sandero', 'Logan', 'Duster', 'Jogger', 'Spring'],
  Fiat: ['Egea', 'Tipo', 'Punto', 'Linea', '500', 'Panda', 'Doblo', 'Fiorino', 'Ducato'],
  Ford: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'Mondeo', 'Tourneo Courier', 'Tourneo Custom', 'Transit', 'Transit Custom'],
  Honda: ['Civic', 'City', 'Jazz', 'HR-V', 'CR-V'],
  Hyundai: ['i10', 'i20', 'i30', 'Accent', 'Elantra', 'Bayon', 'Kona', 'Tucson', 'Ioniq 5'],
  Kia: ['Picanto', 'Rio', 'Ceed', 'Stonic', 'Sportage', 'Sorento', 'EV3', 'EV6'],
  Jeep: ['Renegade', 'Compass', 'Cherokee', 'Grand Cherokee', 'Avenger'],
  Lexus: ['CT', 'IS', 'UX', 'NX', 'RX'],
  Mazda: ['2', '3', '6', 'CX-3', 'CX-5', 'MX-5'],
  'Mercedes-Benz': ['A Serisi', 'B Serisi', 'C Serisi', 'E Serisi', 'CLA', 'GLA', 'GLB', 'GLC', 'Vito', 'Sprinter'],
  MINI: ['Cooper', 'Cooper S', 'Clubman', 'Countryman'],
  Mitsubishi: ['Colt', 'Lancer', 'ASX', 'Eclipse Cross', 'Outlander', 'L200'],
  Nissan: ['Micra', 'Juke', 'Qashqai', 'X-Trail', 'Leaf'],
  Opel: ['Corsa', 'Astra', 'Insignia', 'Mokka', 'Crossland', 'Grandland', 'Combo'],
  Peugeot: ['208', '2008', '308', '3008', '408', '5008', 'Partner', 'Rifter'],
  Renault: ['Clio', 'Megane', 'Symbol', 'Taliant', 'Captur', 'Fluence', 'Austral', 'Kangoo', 'Trafic'],
  SEAT: ['Ibiza', 'Leon', 'Arona', 'Ateca'],
  Škoda: ['Fabia', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq'],
  Subaru: ['Impreza', 'XV', 'Forester', 'Outback', 'Legacy'],
  Suzuki: ['Swift', 'Baleno', 'Vitara', 'SX4 S-Cross', 'Jimny'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  Togg: ['T10X', 'T10F'],
  Toyota: ['Yaris', 'Corolla', 'C-HR', 'RAV4', 'Hilux', 'Proace City'],
  Volkswagen: ['Polo', 'Golf', 'Jetta', 'Passat', 'T-Cross', 'T-Roc', 'Tiguan', 'Caddy', 'Transporter'],
  Volvo: ['S60', 'S90', 'V60', 'XC40', 'XC60', 'XC90'],
};

/** Yaygın motor seçenekleri; tüm yıllar/donanımlar için uyumluluk veya parça kataloğu değildir.
 * Yakıt, vites ve model yılı ruhsata göre ayrıca girilir; seçenekten tahmin edilmez.
 * Kaynak örnekleri: docs/vehicle-catalog.md. */
export const vehicleVariants: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  Audi: { A3: ['1.4 TFSI', '1.5 TFSI', '1.6 TDI', '2.0 TDI'], A4: ['1.4 TFSI', '2.0 TDI'], Q3: ['1.4 TFSI', '2.0 TDI'] },
  BMW: { '1 Serisi': ['116i', '118i', '116d', '118d'], '3 Serisi': ['316i', '320i', '320d'], '5 Serisi': ['520i', '520d'], X1: ['sDrive18i', 'sDrive18d'] },
  Chevrolet: { Cruze: ['1.6', '1.8', '2.0 VCDi'], Aveo: ['1.2', '1.4', '1.3 Dizel'] },
  Citroën: { C3: ['1.2 PureTech', '1.4 HDi', '1.5 BlueHDi', '1.6 BlueHDi'], C4: ['1.2 PureTech', '1.5 BlueHDi', '1.6 HDi'], 'C4 X': ['1.2 PureTech', '1.5 BlueHDi'], Berlingo: ['1.5 BlueHDi', '1.6 HDi'] },
  CUPRA: { Leon: ['1.5 eTSI', '2.0 TSI'], Formentor: ['1.5 TSI', '1.5 eTSI', '2.0 TSI'] },
  Dacia: { Sandero: ['0.9 TCe', '1.0 SCe', '1.0 TCe', '1.5 dCi'], Logan: ['1.4', '1.6', '1.5 dCi'], Duster: ['1.0 ECO-G', '1.3 TCe', '1.5 dCi', '1.5 Blue dCi', '1.6 SCe'] },
  Fiat: { Egea: ['1.0 FireFly', '1.4 FIRE', '1.3 Multijet', '1.6 Multijet', '1.5 Hybrid'], Linea: ['1.4 FIRE', '1.3 Multijet', '1.6 Multijet'], Punto: ['1.2', '1.4', '1.3 Multijet'], Doblo: ['1.3 Multijet', '1.6 Multijet', '1.5 BlueHDi'], Fiorino: ['1.4 FIRE', '1.3 Multijet'], '500': ['1.2', '0.9 TwinAir', '1.0 Hybrid'] },
  Ford: { Fiesta: ['1.0 EcoBoost', '1.25', '1.4 TDCi', '1.5 TDCi', '1.6 TDCi'], Focus: ['1.0 EcoBoost', '1.5 EcoBoost', '1.6 Ti-VCT', '1.5 TDCi', '1.6 TDCi', '1.5 EcoBlue'], Kuga: ['1.5 EcoBoost', '1.5 TDCi', '1.5 EcoBlue'], 'Tourneo Courier': ['1.0 EcoBoost', '1.5 TDCi', '1.5 EcoBlue'] },
  Honda: { Civic: ['1.6 i-VTEC', '1.5 VTEC Turbo', '1.6 i-DTEC', '2.0 e:HEV'], City: ['1.5 i-VTEC'], Jazz: ['1.4 i-VTEC', '1.5 i-VTEC', '1.5 e:HEV'] },
  Hyundai: { i10: ['1.0 MPI', '1.2 MPI'], i20: ['1.0 T-GDI', '1.2 MPI', '1.4 MPI', '1.4 CRDi'], i30: ['1.4 MPI', '1.6 GDI', '1.6 CRDi'], Accent: ['1.3', '1.5 CRDi', '1.6 CRDi'], Elantra: ['1.6 MPI', '1.6 CRDi'], Bayon: ['1.0 T-GDI', '1.4 MPI'], Tucson: ['1.6 GDI', '1.6 T-GDI', '1.6 CRDi'] },
  Jeep: { Renegade: ['1.4 MultiAir', '1.6 Multijet'], Compass: ['1.4 MultiAir', '1.6 Multijet'] },
  Kia: { Rio: ['1.2 MPI', '1.4 MPI', '1.4 CRDi'], Ceed: ['1.0 T-GDI', '1.5 T-GDI', '1.6 CRDi'], Stonic: ['1.0 T-GDI', '1.4 MPI'], Sportage: ['1.6 GDI', '1.6 T-GDI', '1.6 CRDi'] },
  'Mercedes-Benz': { 'A Serisi': ['A 180', 'A 200', 'A 180 d'], 'B Serisi': ['B 180', 'B 180 d'], 'C Serisi': ['C 180', 'C 200', 'C 200 d', 'C 220 d'], 'E Serisi': ['E 180', 'E 200', 'E 220 d'], CLA: ['180', '200', '180 d'], Vito: ['111 CDI', '114 CDI', '119 CDI'] },
  Nissan: { Micra: ['1.2', '1.0 IG-T', '1.5 dCi'], Juke: ['1.0 DIG-T', '1.2 DIG-T', '1.5 dCi', '1.6'], Qashqai: ['1.2 DIG-T', '1.3 DIG-T', '1.5 dCi', '1.6 dCi', '1.3 Mild Hybrid', '1.5 e-POWER'] },
  Opel: { Corsa: ['1.2', '1.4', '1.3 CDTI', '1.2 Turbo'], Astra: ['1.4 Turbo', '1.6', '1.3 CDTI', '1.6 CDTI', '1.5 Dizel', '1.2 Turbo'], Insignia: ['1.6 Turbo', '1.6 CDTI', '2.0 CDTI'], Mokka: ['1.2 Turbo', '1.4 Turbo', '1.6 CDTI'], Combo: ['1.5 Dizel', '1.6 CDTI'] },
  Peugeot: { '208': ['1.2 PureTech', '1.4 HDi', '1.5 BlueHDi', '1.6 BlueHDi'], '2008': ['1.2 PureTech', '1.5 BlueHDi', '1.6 e-HDi'], '308': ['1.2 PureTech', '1.6 THP', '1.6 HDi', '1.5 BlueHDi'], '3008': ['1.2 PureTech', '1.6 THP', '1.6 HDi', '1.5 BlueHDi'], Rifter: ['1.5 BlueHDi'], Partner: ['1.6 HDi', '1.5 BlueHDi'] },
  Renault: { Clio: ['0.9 TCe', '1.0 SCe', '1.0 TCe', '1.2', '1.3 TCe', '1.5 dCi', '1.5 Blue dCi', '1.6 E-Tech Hybrid'], Megane: ['1.3 TCe', '1.6', '1.5 dCi', '1.5 Blue dCi', '1.6 dCi'], Symbol: ['1.2', '1.4', '1.5 dCi', '0.9 TCe'], Taliant: ['1.0 SCe', '1.0 TCe'], Fluence: ['1.6', '1.5 dCi'], Captur: ['0.9 TCe', '1.2 TCe', '1.3 TCe', '1.5 dCi'], Kangoo: ['1.5 dCi', '1.5 Blue dCi'] },
  SEAT: { Ibiza: ['1.0 MPI', '1.0 TSI', '1.2 TSI', '1.4', '1.4 TDI', '1.6 TDI'], Leon: ['1.0 TSI', '1.2 TSI', '1.4 TSI', '1.5 TSI', '1.5 eTSI', '1.6 TDI'], Arona: ['1.0 TSI', '1.5 TSI', '1.6 TDI'], Ateca: ['1.4 TSI', '1.5 TSI', '1.6 TDI'] },
  Škoda: { Fabia: ['1.0 MPI', '1.0 TSI', '1.2 TSI', '1.4 TDI'], Scala: ['1.0 TSI', '1.5 TSI', '1.6 TDI'], Octavia: ['1.0 TSI', '1.2 TSI', '1.4 TSI', '1.5 TSI', '1.5 eTSI', '1.6 TDI', '2.0 TDI'], Superb: ['1.4 TSI', '1.5 TSI', '1.6 TDI', '2.0 TDI'], Kamiq: ['1.0 TSI', '1.5 TSI'], Karoq: ['1.0 TSI', '1.5 TSI', '1.6 TDI'], Kodiaq: ['1.4 TSI', '1.5 TSI', '2.0 TDI'] },
  Suzuki: { Swift: ['1.2', '1.2 Hybrid'], Vitara: ['1.6', '1.4 Boosterjet', '1.4 Hybrid'] },
  Tesla: { 'Model 3': ['Standard Range Plus', 'Long Range', 'Performance'], 'Model Y': ['RWD', 'Long Range', 'Performance'] },
  Togg: { T10X: ['V1 Standart Menzil', 'V2 Uzun Menzil'] },
  Toyota: { Yaris: ['1.0', '1.33', '1.5', '1.5 Hybrid'], Corolla: ['1.33', '1.5', '1.6 Valvematic', '1.4 D-4D', '1.8 Hybrid'], 'C-HR': ['1.2 Turbo', '1.8 Hybrid', '2.0 Hybrid'], RAV4: ['2.0', '2.5 Hybrid'], Hilux: ['2.4 D-4D', '2.8 D-4D'], 'Proace City': ['1.5 Dizel'] },
  Volkswagen: { Polo: ['1.0 MPI', '1.0 TSI', '1.2 TSI', '1.4', '1.4 TDI', '1.6 TDI'], Golf: ['1.0 TSI', '1.0 eTSI', '1.2 TSI', '1.4 TSI', '1.5 TSI', '1.5 eTSI', '1.6 TDI', '2.0 TDI', '2.0 TSI GTI'], Jetta: ['1.2 TSI', '1.4 TSI', '1.6 TDI'], Passat: ['1.4 TSI', '1.5 TSI', '1.6 TDI', '2.0 TDI'], 'T-Cross': ['1.0 TSI', '1.5 TSI'], 'T-Roc': ['1.0 TSI', '1.5 TSI', '1.6 TDI'], Tiguan: ['1.4 TSI', '1.5 TSI', '2.0 TDI'], Caddy: ['1.6 TDI', '2.0 TDI'], Transporter: ['1.9 TDI', '2.0 TDI'] },
  Volvo: { S60: ['1.6 D2', '2.0 D4', '2.0 T4'], S90: ['2.0 D4', '2.0 B5'], XC40: ['1.5 T3', '2.0 D3', '2.0 B4'], XC60: ['2.0 D4', '2.0 B5'] },
};

export function vehicleModelOptions(brand: string, vehicles: readonly { brand: string; model: string }[] = []) {
  const key = vehicleCatalogKey(brand);
  if (!key) return [];
  const canonical = Object.keys(vehicleModels).find(name => vehicleCatalogKey(name) === key);
  const variants = canonical ? vehicleVariants[canonical] ?? {} : {};
  return vehicleOptions([
    ...(canonical ? vehicleModels[canonical] : []),
    ...Object.entries(variants).flatMap(([model, engines]) => engines.map(engine => vehicleVariantName(model, engine))),
    ...vehicles.filter(vehicle => vehicleCatalogKey(vehicle.brand) === key).map(vehicle => vehicle.model),
  ]);
}

function vehicleVariantName(model: string, engine: string) {
  return model.endsWith(' Serisi') ? engine : `${model} ${engine}`;
}

/** Yalnız katalogda tanınan tam motor seçeneğinden ana modele döner; kasa adlarını tahmin etmez. */
export function vehicleBaseModel(brand: string, model: string) {
  const canonical = Object.keys(vehicleVariants).find(name => vehicleCatalogKey(name) === vehicleCatalogKey(brand));
  if (canonical) {
    for (const [base, engines] of Object.entries(vehicleVariants[canonical])) {
      if (engines.some(engine => vehicleCatalogKey(vehicleVariantName(base, engine)) === vehicleCatalogKey(model))) return base;
    }
  }
  return model;
}

export function vehicleCatalogKey(value: string) {
  const key = value.trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
  return key === 'vw' ? 'volkswagen' : key === 'mercedes' ? 'mercedesbenz' : key;
}

export function vehicleOptions(values: readonly string[]) {
  return [...new Map(values.map(value => value.trim()).filter(Boolean).map(value => [vehicleCatalogKey(value), value] as const).reverse()).values()]
    .sort((a, b) => a.localeCompare(b, 'tr'));
}
