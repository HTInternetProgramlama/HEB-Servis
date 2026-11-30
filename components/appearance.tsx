'use client';
import { useEffect, useRef, useState } from 'react';
import { previewBranding } from './brand-theme';
import { Button, Card, Field } from './ui';
import { Icon } from './icons';
import { BrandLogo } from './brand-logo';
import { ChatInput, ChatLog, useChat } from './chat';
import { buttonStyles, fills, densities, cardStyles, menus, fontScales, contrast, defaultBranding, LOGO_MAX_CHARS, normalizeBranding, type Branding, type FontChoice, type Radius, type SidebarStyle, type ThemeMode, navPages } from '@/lib/branding';

export const presets: { name: string; b: Partial<Branding> }[] = [
  { name: 'Atölye turuncu', b: { accent: '#d9480f', sidebar: 'açık', radius: 'standart', font: 'modern' } },
  { name: 'Kurumsal lacivert', b: { accent: '#1e3a8a', sidebar: 'koyu', radius: 'keskin', font: 'sistem' } },
  { name: 'Zümrüt', b: { accent: '#166534', sidebar: 'açık', radius: 'yuvarlak', font: 'modern' } },
  { name: 'Bordo prestij', b: { accent: '#8b1e3f', sidebar: 'vurgu', radius: 'standart', font: 'klasik' } },
  { name: 'Grafit', b: { accent: '#374151', sidebar: 'koyu', radius: 'keskin', font: 'modern' } },
  { name: 'Elektrik moru', b: { accent: '#6d3fc0', sidebar: 'vurgu', radius: 'yuvarlak', font: 'modern' } },
];

const modeLabel: Record<ThemeMode, string> = { system: 'Cihaza uy', light: 'Açık', dark: 'Koyu' };
const sidebarLabel: Record<SidebarStyle, string> = { 'açık': 'Açık', koyu: 'Koyu', vurgu: 'Marka renginde' };
const radiusLabel: Record<Radius, string> = { keskin: 'Keskin', standart: 'Standart', yuvarlak: 'Yuvarlak' };
const fontLabel: Record<FontChoice, string> = { modern: 'Modern (Geist)', sistem: 'Sistem', klasik: 'Klasik (serif)' };

function Seg<T extends string>({ value, options, labels, onChange, label }: { value: T; options: readonly T[]; labels: Record<T, string>; onChange: (v: T) => void; label: string }) {
  return <div className="field"><span className="field-label">{label}</span><div className="seg" role="radiogroup" aria-label={label}>
    {options.map(o => <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? 'active' : ''} onClick={() => onChange(o)}>{labels[o]}</button>)}
  </div></div>;
}

/** Görseli tarayıcıda küçültür (en fazla 360×120) ve WebP/PNG veri URL'sine çevirir. SVG de raster'a dönüşür. */
export async function shrinkLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|svg\+xml|gif)$/.test(file.type)) throw new Error('PNG, JPEG, WebP veya SVG yükleyin.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Dosya 5 MB\'tan büyük olamaz.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Görsel okunamadı.')); i.src = url; });
    for (const [maxW, maxH, q] of [[360, 120, 0.9], [280, 96, 0.82], [200, 72, 0.75]] as const) {
      const w0 = img.naturalWidth || 360, h0 = img.naturalHeight || 120;
      const scale = Math.min(1, maxW / w0, maxH / h0);
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * scale)); c.height = Math.max(1, Math.round(h0 * scale));
      const ctx = c.getContext('2d'); if (!ctx) throw new Error('Tarayıcı görsel işlemeyi desteklemiyor.');
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, c.width, c.height);
      let data = c.toDataURL('image/webp', q);
      if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
      if (data.length <= LOGO_MAX_CHARS) return data;
    }
    throw new Error('Logo küçültüldükten sonra da çok büyük; daha sade bir görsel deneyin.');
  } finally { URL.revokeObjectURL(url); }
}

const same = (x: Branding, y: Branding) => JSON.stringify(x) === JSON.stringify(y);
/** Görünüm değişikliklerinin geri/ileri geçmişi (yalnız bu ekranda, kaydetmeden önce). */
function useHistory(value: Branding, onChange: (b: Branding) => void) {
  const past = useRef<Branding[]>([]), future = useRef<Branding[]>([]);
  const [, bump] = useState(0);
  const apply = (next: Branding) => { if (same(next, value)) return; past.current = [...past.current.slice(-49), value]; future.current = []; onChange(next); bump(n => n + 1) };
  const undo = () => { const prev = past.current.pop(); if (!prev) return; future.current.push(value); onChange(prev); bump(n => n + 1) };
  const redo = () => { const next = future.current.pop(); if (!next) return; past.current.push(value); onChange(next); bump(n => n + 1) };
  return { apply, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, steps: past.current.length };
}

export function AppearanceEditor({ value, onChange, saved, assistant = true }: { value: Branding | undefined; onChange: (b: Branding) => void; saved?: Branding; assistant?: boolean }) {
  const b = normalizeBranding(value);
  const h = useHistory(b, onChange);
  const set = (p: Partial<Branding>) => h.apply(normalizeBranding({ ...b, ...p }));
  const base = normalizeBranding(saved);
  const changed = saved !== undefined && !same(b, base);
  const [comparing, setComparing] = useState(false);
  // Karşılaştırma: basılı tutulduğu ya da açık olduğu sürece kayıtlı görünüm gösterilir; bırakınca yeni hâle dönülür.
  useEffect(() => { if (!comparing) return; previewBranding(base); return () => previewBranding(changed ? b : null) }, [comparing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); h.undo() }
      else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); h.redo() }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const toolbar = <div className="appearance-bar" role="toolbar" aria-label="Görünüm geçmişi">
    <button type="button" className="btn sm" disabled={!h.canUndo} onClick={h.undo} title="Geri al (Ctrl+Z)"><Icon name="left" size={13} />Geri al</button>
    <button type="button" className="btn sm" disabled={!h.canRedo} onClick={h.redo} title="İleri al (Ctrl+Y)">İleri al<Icon name="right" size={13} /></button>
    {saved !== undefined && <button type="button" className={'btn sm ' + (comparing ? 'active' : '')} disabled={!changed} aria-pressed={comparing}
      onPointerDown={() => setComparing(true)} onPointerUp={() => setComparing(false)} onPointerLeave={() => setComparing(false)}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setComparing(true) } }} onKeyUp={() => setComparing(false)}
      title="Basılı tuttuğunuz sürece kayıtlı görünüm gösterilir"><Icon name="eye" size={13} />{comparing ? 'Kayıtlı görünüm' : 'Basılı tut: kayıtlıyla karşılaştır'}</button>}
    <span className="appearance-state">{comparing ? 'Şu an kayıtlı görünüm gösteriliyor' : changed ? `${h.steps} değişiklik · kaydedilmedi` : 'Kayıtlı görünüm'}</span>
  </div>;
  const file = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');
  const weak = contrast(b.accent, '#ffffff') < 3;

  return <div className="appearance">
    {toolbar}
    <div className="appearance-main">
      <Card title="Logo ve marka adı" sub="Logo yan menüde, giriş sayfasında, müşteri portalında ve yazdırılan servis formunda görünür.">
        <div className="logo-drop">
          <div className="logo-preview">{<BrandLogo />}</div>
          <div className="btn-row">
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setLogoError('');
              try { set({ logo: await shrinkLogo(f) }) } catch (err) { setLogoError(err instanceof Error ? err.message : 'Logo yüklenemedi.') }
            }} />
            <Button icon="upload" onClick={() => file.current?.click()}>{b.logo ? 'Logoyu değiştir' : 'Logo yükle'}</Button>
            {b.logo && <Button onClick={() => set({ logo: undefined })}>Logoyu kaldır</Button>}
          </div>
          {logoError && <p className="small text-bad" role="alert">{logoError}</p>}
          <p className="small muted">Şeffaf arka planlı yatay logo en iyi sonucu verir. Görsel tarayıcıda küçültülür (en fazla 360×120 piksel).</p>
        </div>
        <Field label="Marka adı" hint="Boş bırakılırsa “HEB Servis” yazar"><input value={b.brandName ?? ''} maxLength={40} placeholder="Ör. Usta Oto Servis" onChange={e => set({ brandName: e.target.value })} /></Field>
      </Card>

      <Card title="Renk ve tema">
        <div className="field"><span className="field-label">Hazır görünümler</span>
          <div className="preset-grid">{presets.map(p => <button type="button" key={p.name} className={'preset ' + (b.accent === p.b.accent && b.sidebar === p.b.sidebar ? 'active' : '')} onClick={() => set(p.b)}>
            <span className="preset-swatch" style={{ background: p.b.accent }}><i style={{ background: p.b.sidebar === 'koyu' ? '#1b1d21' : p.b.sidebar === 'vurgu' ? p.b.accent : '#f3f1ee' }} /></span>{p.name}
          </button>)}</div>
        </div>
        <div className="grid-2 form mt">
          <Field label="Vurgu rengi" hint={weak ? 'Bu renk beyaz yazıyla zayıf kalır; düğmelerde koyu yazı kullanılacak.' : 'Düğmeler, bağlantılar ve seçili öğeler'}>
            <div className="color-pick"><input type="color" value={b.accent} onChange={e => set({ accent: e.target.value })} aria-label="Vurgu rengi seçici" />
              <input className="mono" value={b.accent} maxLength={7} onChange={e => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) set({ accent: v }) }} aria-label="Renk kodu" /></div>
          </Field>
          <Seg label="Varsayılan tema" value={b.mode} options={['system', 'light', 'dark']} labels={modeLabel} onChange={mode => set({ mode })} />
          <Seg label="Yan menü" value={b.sidebar} options={['açık', 'koyu', 'vurgu']} labels={sidebarLabel} onChange={sidebar => set({ sidebar })} />
          <Seg label="Köşeler" value={b.radius} options={['keskin', 'standart', 'yuvarlak']} labels={radiusLabel} onChange={radius => set({ radius })} />
          <Seg label="Yazı tipi" value={b.font} options={['modern', 'sistem', 'klasik']} labels={fontLabel} onChange={font => set({ font })} />
          <Seg label="Düğme köşesi" value={b.buttons} options={buttonStyles} labels={{ köşeli: 'Köşeli', standart: 'Standart', hap: 'Hap' }} onChange={buttons => set({ buttons })} />
          <Seg label="Birincil düğme" value={b.buttonFill} options={fills} labels={{ dolu: 'Dolu', çerçeve: 'Çerçeve', yumuşak: 'Yumuşak' }} onChange={buttonFill => set({ buttonFill })} />
          <Seg label="Boşluk yoğunluğu" value={b.density} options={densities} labels={{ sıkı: 'Sıkı', normal: 'Normal', ferah: 'Ferah' }} onChange={density => set({ density })} />
          <Seg label="Kart görünümü" value={b.cards} options={cardStyles} labels={{ gölgeli: 'Gölgeli', çizgili: 'Çizgili', düz: 'Düz' }} onChange={cards => set({ cards })} />
          <Seg label="Masaüstü menüsü" value={b.menu} options={menus} labels={{ geniş: 'Geniş', dar: 'Dar (simgeli)' }} onChange={menu => set({ menu })} />
          <Seg label="Yazı boyutu" value={b.fontScale} options={fontScales} labels={{ küçük: 'Küçük', normal: 'Normal', büyük: 'Büyük' }} onChange={fontScale => set({ fontScale })} />
        </div>
        <p className="small muted mt">Kullanıcı kendi cihazında açık/koyu düğmesine basarsa onun seçimi geçerli olur. Değişiklikler kaydetmeden önce bu ekranda önizlenir.</p>
        <div className="btn-row mt"><Button onClick={() => onChange({ ...defaultBranding, ...(b.logo ? { logo: b.logo } : {}), ...(b.brandName ? { brandName: b.brandName } : {}), ...(b.hiddenNav ? { hiddenNav: b.hiddenNav } : {}) })}>Varsayılan renklere dön</Button></div>
      </Card>
      <Card title="Menüde görünen sayfalar" sub="Kullanılmayan sayfaları yan menüden gizleyin. Yalnız görünümdür: yetkiler değişmez, sayfa komut paletinden (Ctrl+K) açılmaya devam eder. Bekleyen işi olan sayfa gizli olsa da görünür.">
        <div className="nav-picker">
          {navPages.map(p => { const off = b.hiddenNav?.includes(p.href) ?? false;
            return <label key={p.href} className={'nav-pick ' + (off ? 'off' : '')}><input type="checkbox" checked={!off} onChange={() => set({ hiddenNav: off ? (b.hiddenNav ?? []).filter(h => h !== p.href) : [...(b.hiddenNav ?? []), p.href] })} />{p.label}</label> })}
        </div>
        <p className="small muted mt">Genel bakış ve Ayarlar her zaman görünür. {b.hiddenNav?.length ? `${b.hiddenNav.length} sayfa gizli.` : 'Tüm sayfalar görünüyor.'}</p>
      </Card>
    </div>
    <div className="appearance-side">
      {assistant && <ThemeAssistant current={b} onPatch={p => set(p)} />}
      <Card title="Önizleme">
        <div className={"theme-sample " + (b.menu === 'dar' ? 'sample-narrow' : '')}>
          <div className="ts-side"><BrandLogo /><span className="ts-link active" title="Atölye panosu"><Icon name="wrench" size={14} /><span>Atölye panosu</span></span><span className="ts-link" title="Randevular"><Icon name="calendar" size={14} /><span>Randevular</span></span></div>
          <div className="ts-body">
            <div className="btn-row"><button type="button" className="btn primary sm">Kaydet</button><button type="button" className="btn sm">Vazgeç</button></div>
            <div className="card mt"><div className="card-head"><h2>Servis kartı örneği</h2></div><div className="card-body">Bakım ve son kontrol</div><table className="table"><thead><tr><th>İşlem</th><th>Durum</th></tr></thead><tbody><tr><td>Periyodik bakım</td><td>Hazır</td></tr><tr><td>Fren kontrolü</td><td>İşlemde</td></tr></tbody></table></div>
            <p className="small">Bağlantı örneği: <a href="#onizleme" onClick={e => e.preventDefault()}>iş emri İE-0012</a></p>
            <div className="btn-row"><span className="tag red">Gecikti</span><span className="tag orange">Acil</span><span className="tag green">Zamanında</span></div>
          </div>
        </div>
      </Card>
    </div>
  </div>;
}

const ideas = ['Lacivert, koyu menü, keskin köşeler', 'Sıcak ve samimi bir aile işletmesi', 'Premium, lüks araç servisi', 'Şu anki görünüm hakkında ne düşünüyorsun?'];
const fieldName: Record<string, string> = { accent: 'renk', mode: 'tema', radius: 'köşeler', sidebar: 'menü', font: 'yazı tipi', buttons: 'düğme köşesi', buttonFill: 'düğme stili', density: 'yoğunluk', cards: 'kartlar', menu: 'menü genişliği', fontScale: 'yazı boyutu', hiddenNav: 'gizli sayfalar' };
const fieldValue = (k: string, v: unknown) => k === 'hiddenNav' ? ((v as string[] | undefined)?.length ? (v as string[]).map(h => navPages.find(p => p.href === h)?.label ?? h).join(', ') : 'yok') : String(v);
/** Görünümü sohbetle düzenler. Basit tarifler sunucuda yerel kurallarla (ücretsiz) çözülür; gerisi kısa bir model çağrısıdır. */
export function ThemeAssistant({ onPatch, current }: { onPatch: (p: Partial<Branding>) => void; current?: Branding }) {
  const chat = useChat();
  const send = (text: string) => void chat.send(text, async history => {
    const r = await fetch('/api/ai/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'theme', text, history, current: current && { ...current, logo: undefined } }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || 'İstek tamamlanamadı.');
    const patch = (d.patch ?? {}) as Partial<Branding>;
    const before = normalizeBranding(current), after = normalizeBranding({ ...before, ...patch });
    const changed = (Object.keys(patch) as (keyof Branding)[]).filter(k => JSON.stringify(after[k] ?? []) !== JSON.stringify(before[k] ?? []));
    if (changed.length) onPatch(patch);
    return { text: d.note, engine: d.ai ? d.engine : 'Yerel kural · ücretsiz', ai: d.ai, notice: d.notice ?? (changed.length ? undefined : 'Görünümde değişiklik yapılmadı.'),
      extra: <>
        {changed.length > 0 && <div className="chips">{changed.map(k => <span key={k} className="tag green">{fieldName[k] ?? k}: {fieldValue(k, after[k])}</span>)}</div>}
        {d.unsupported && <p className="theme-cannot"><b>Yapamadığım:</b> {d.unsupported}</p>}
      </> };
  });
  return <Card title="Yapay zekâ ile tasarla" sub="Sohbet ederek görünümü değiştirin; “biraz daha koyu”, “sence nasıl?” gibi devam edebilirsiniz. Kaydetmeden kalıcı olmaz.">
    <div className="chat-box compact">
      <ChatLog msgs={chat.msgs} busy={chat.busy} empty={<div className="chat-empty"><p>İstediğiniz görünümü anlatın.</p><div className="chips">{ideas.map(x => <button type="button" key={x} className="chip" disabled={chat.busy} onClick={() => send(x)}>{x}</button>)}</div></div>} />
      <ChatInput id="theme-text" busy={chat.busy} onSend={send} min={3} placeholder="Ör. bordo, yuvarlak köşeli, koyu tema" />
    </div>
    <details className="theme-limits"><summary>Neleri değiştirebilir?</summary>
      <p><b>Değiştirebilir:</b> vurgu rengi, açık/koyu tema, köşeler, menü rengi ve genişliği, menüde görünen sayfalar, yazı tipi ve boyutu, düğme ve kart biçimi, boşluklar.</p>
      <p><b>Değiştiremez:</b> sayfa silme veya ekleme, menü sırası ve sayfa adları, sayfa içi yerleşim ve metinler, yetkiler. Bunları isterseniz yapamadığını söyler ve en yakın seçeneği önerir.</p>
    </details>
    <p className="small muted">Renk adları, “koyu tema”, “yuvarlak köşe” gibi kısa tarifler model çağrısı yapmadan çözülür.</p>
  </Card>;
}
