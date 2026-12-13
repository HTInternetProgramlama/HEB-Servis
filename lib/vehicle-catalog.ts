export const vehicleModels: Readonly<Record<string, readonly string[]>> = {
  Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'Q2', 'Q3', 'Q5', 'Q7'],
  BMW: ['1 Serisi', '2 Serisi', '3 Serisi', '4 Serisi', '5 Serisi', 'X1', 'X2', 'X3', 'X5'],
  BYD: ['Atto 3', 'Dolphin', 'Seal', 'Seal U'],
  Citroën: ['C3', 'C3 Aircross', 'C4', 'C4 X', 'C5 Aircross', 'Berlingo'],
  Dacia: ['Sandero', 'Logan', 'Duster', 'Jogger', 'Spring'],
  Fiat: ['Egea', 'Tipo', 'Punto', 'Linea', '500', 'Panda', 'Doblo', 'Fiorino', 'Ducato'],
  Ford: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'Mondeo', 'Tourneo Courier', 'Tourneo Custom', 'Transit', 'Transit Custom'],
  Honda: ['Civic', 'City', 'Jazz', 'HR-V', 'CR-V'],
  Hyundai: ['i10', 'i20', 'i30', 'Accent', 'Elantra', 'Bayon', 'Kona', 'Tucson', 'Ioniq 5'],
  Kia: ['Picanto', 'Rio', 'Ceed', 'Stonic', 'Sportage', 'Sorento', 'EV3', 'EV6'],
  'Mercedes-Benz': ['A Serisi', 'B Serisi', 'C Serisi', 'E Serisi', 'CLA', 'GLA', 'GLB', 'GLC', 'Vito', 'Sprinter'],
  Nissan: ['Micra', 'Juke', 'Qashqai', 'X-Trail', 'Leaf'],
  Opel: ['Corsa', 'Astra', 'Insignia', 'Mokka', 'Crossland', 'Grandland', 'Combo'],
  Peugeot: ['208', '2008', '308', '3008', '408', '5008', 'Partner', 'Rifter'],
  Renault: ['Clio', 'Megane', 'Symbol', 'Taliant', 'Captur', 'Fluence', 'Austral', 'Kangoo', 'Trafic'],
  SEAT: ['Ibiza', 'Leon', 'Arona', 'Ateca'],
  Škoda: ['Fabia', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  Togg: ['T10X', 'T10F'],
  Toyota: ['Yaris', 'Corolla', 'C-HR', 'RAV4', 'Hilux', 'Proace City'],
  Volkswagen: ['Polo', 'Golf', 'Jetta', 'Passat', 'T-Cross', 'T-Roc', 'Tiguan', 'Caddy', 'Transporter'],
  Volvo: ['S60', 'S90', 'V60', 'XC40', 'XC60', 'XC90'],
};

export function vehicleCatalogKey(value: string) {
  const key = value.trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
  return key === 'vw' ? 'volkswagen' : key === 'mercedes' ? 'mercedesbenz' : key;
}

export function vehicleOptions(values: readonly string[]) {
  return [...new Map(values.map(value => [vehicleCatalogKey(value), value] as const).reverse()).values()]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr'));
}
