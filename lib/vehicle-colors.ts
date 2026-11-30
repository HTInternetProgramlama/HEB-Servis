/** Ruhsattaki renk adını ekranda gösterilecek tona çevirir ("Metalik gri", "Lacivert", "Gümüş gri" gibi). */
const tones: [RegExp, string][] = [
  [/lacivert/, '#1f2f57'], [/bordo/, '#6d1f2a'], [/füme|antrasit/, '#4a4e54'], [/gümüş/, '#c1c7cc'], [/şampanya/, '#d8c8a4'],
  [/turkuaz/, '#2a9a9a'], [/mor|eflatun/, '#5d3d7a'], [/pembe/, '#d77d9c'], [/turuncu/, '#ca6d30'], [/sarı/, '#dfbd42'],
  [/bej|krem/, '#d5c6ab'], [/kahve/, '#856344'], [/yeşil|haki/, '#4a7953'], [/kırmızı/, '#b83332'], [/mavi/, '#356eaa'],
  [/siyah/, '#1d1d1f'], [/gri/, '#8e949a'], [/beyaz|inci/, '#ffffff'],
];
export function colorTone(name: string | undefined): string | null {
  const t = (name ?? '').trim().toLocaleLowerCase('tr');
  if (!t) return null;
  return tones.find(([re]) => re.test(t))?.[1] ?? null;
}
