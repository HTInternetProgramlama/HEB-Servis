'use client';
/**
 * Firma görünümünü uygular: vurgu rengi/köşe/yazı tipi değişkenleri, menü stili ve varsayılan tema.
 * Giriş öncesi sayfalar için görünüm herkese açık /api/branding'den alınır ve ilk boyamadan önce
 * yerel önbellekten uygulanır (renk sıçraması olmaz).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useStore } from './store';
import { appearanceOptions, type AppearanceKey, defaultBranding, brandingCss, normalizeBranding, type Branding } from '@/lib/branding';

import { BRAND_CACHE } from '@/lib/branding-boot';

/* Ayarlar ekranındaki kaydedilmemiş canlı önizleme. */
let preview: Branding | null = null;
const listeners = new Set<() => void>();
export function previewBranding(b: Branding | null) { preview = b; listeners.forEach(l => l()); }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } };

let publicCache: { name: string; branding: Branding } | null = null;
function usePublicBranding(enabled: boolean) {
  const [value, setValue] = useState(publicCache);
  useEffect(() => {
    if (!enabled || publicCache) return;
    let alive = true;
    fetch('/api/branding').then(r => r.ok ? r.json() : null).then(d => { if (d && alive) { publicCache = { name: d.name, branding: normalizeBranding(d.branding) }; setValue(publicCache); } }).catch(() => {});
    return () => { alive = false };
  }, [enabled]);
  return value;
}

function useResolved() {
  const { state, ready } = useStore();
  const pending = useSyncExternalStore(subscribe, () => preview, () => null);
  const pub = usePublicBranding(ready && !state);
  const source = pending ?? state?.settings.branding ?? pub?.branding;
  return { branding: normalizeBranding(source), resolved: !!(pending || state || pub), name: state?.settings.company.name ?? pub?.name };
}
/** Geçerli görünüm: önizleme > oturumdaki ayar > herkese açık ayar > varsayılan. */
export function useBranding(): Branding { return useResolved().branding }

export function BrandTheme() {
  const { branding: b, resolved } = useResolved();
  const css = brandingCss(b);
  const options = JSON.stringify(Object.fromEntries((Object.keys(appearanceOptions) as AppearanceKey[]).map(k => [k, b[k]])));
  useEffect(() => {
    // Oturum/herkese açık ayar gelmeden önbellekteki görünüm ezilmez.
    if (!resolved) return;
    const root = document.documentElement;
    let tag = document.getElementById('heb-brand-style') as HTMLStyleElement | null;
    if (!tag) { tag = document.createElement('style'); tag.id = 'heb-brand-style'; document.head.appendChild(tag); }
    tag.textContent = css;
    if (b.sidebar === 'açık') delete root.dataset.sidebar; else root.dataset.sidebar = b.sidebar;
    const attrs = JSON.parse(options) as Pick<Branding, AppearanceKey>;
    for (const key of Object.keys(appearanceOptions) as AppearanceKey[]) {
      if (attrs[key] === defaultBranding[key]) delete root.dataset[key]; else root.dataset[key] = attrs[key];
    }
    let chosen: string | null = null;
    try { chosen = localStorage.getItem('heb-theme') } catch { /* gizli sekme */ }
    if (chosen !== 'light' && chosen !== 'dark') root.dataset.theme = b.mode === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : b.mode;
    try { localStorage.setItem(BRAND_CACHE, JSON.stringify({ css, mode: b.mode, sidebar: b.sidebar, ...attrs })) } catch { /* kota/gizli sekme */ }
  }, [css, b.mode, b.sidebar, options, resolved]);
  return null;
}

