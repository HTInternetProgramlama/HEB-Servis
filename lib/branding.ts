/**
 * Firma görünümü: logo, vurgu rengi, varsayılan tema, köşe yumuşaklığı, menü stili, yazı tipi.
 * Saf fonksiyonlar; istemci (canlı önizleme), sunucu (doğrulama) ve testler ortak kullanır.
 */
export type ThemeMode = 'system' | 'light' | 'dark';
export type Radius = 'keskin' | 'standart' | 'yuvarlak';
export type SidebarStyle = 'açık' | 'koyu' | 'vurgu';
export type FontChoice = 'modern' | 'sistem' | 'klasik';

export const buttonStyles = ['köşeli', 'standart', 'hap'] as const;
export const fills = ['dolu', 'çerçeve', 'yumuşak'] as const;
export const densities = ['sıkı', 'normal', 'ferah'] as const;
export const cardStyles = ['gölgeli', 'çizgili', 'düz'] as const;
export const menus = ['geniş', 'dar'] as const;
export const fontScales = ['küçük', 'normal', 'büyük'] as const;
export const appearanceOptions = { buttons: buttonStyles, buttonFill: fills, density: densities, cards: cardStyles, menu: menus, fontScale: fontScales };
export type AppearanceKey = keyof typeof appearanceOptions;
/** Yan menüden gizlenebilen sayfalar. Gizlemek yalnız görünümdür: yetkiler değişmez, sayfa adresle ve
 *  komut paletinden açılabilir. Genel bakış ve Ayarlar gizlenemez (geri almak için gerekli). */
export const navPages = [
  { href: '/randevular', label: 'Randevu takvimi' }, { href: '/atolye', label: 'Atölye panosu' }, { href: '/is-emirleri', label: 'İş emirleri' },
  { href: '/teklifler', label: 'Teklif onayları' }, { href: '/yapay-zeka', label: 'Yapay zekâ asistanı' }, { href: '/musteriler', label: 'Müşteriler' },
  { href: '/araclar', label: 'Araçlar' }, { href: '/hatirlatmalar', label: 'Bakım hatırlatmaları' }, { href: '/tahsilat', label: 'Tahsilat' },
    { href: '/raporlar', label: 'Raporlar' }, { href: '/sigorta', label: 'Sigorta ve kasko' }, { href: '/katalog', label: 'Parça ve işçilik' }, { href: '/stok', label: 'Stok takibi' },
  { href: '/teknisyen-rozetleri', label: 'Teknisyen başarıları' }, { href: '/gunluk', label: 'İşlem günlüğü' },
] as const;
export type NavHref = typeof navPages[number]['href'];
export const navHrefs = navPages.map(p => p.href) as NavHref[];

export interface Branding {
  buttons: typeof buttonStyles[number];
  buttonFill: typeof fills[number];
  density: typeof densities[number];
  cards: typeof cardStyles[number];
  menu: typeof menus[number];
  fontScale: typeof fontScales[number];
  accent: string;          // #rrggbb
  mode: ThemeMode;         // kullanıcı kendi seçmediyse uygulanan tema
  radius: Radius;
  sidebar: SidebarStyle;
  font: FontChoice;
  brandName?: string;      // logonun yanındaki kısa ad; boşsa "HEB Servis"
  logo?: string;           // data:image/(png|jpeg|webp);base64,… (istemcide küçültülür)
  hiddenNav?: NavHref[];   // yan menüde gösterilmeyen sayfalar (yalnız görünüm)
}

export const defaultBranding: Branding = { accent: '#d9480f', mode: 'system', radius: 'standart', sidebar: 'açık', font: 'modern', buttons: 'standart', buttonFill: 'dolu', density: 'normal', cards: 'çizgili', menu: 'geniş', fontScale: 'normal' };
export const LOGO_MAX_CHARS = 120_000; // ~90 KB görsel; her oturum yüklemesinde taşındığı için küçük tutulur
export const modes: ThemeMode[] = ['system', 'light', 'dark'];
export const radii: Radius[] = ['keskin', 'standart', 'yuvarlak'];
export const sidebars: SidebarStyle[] = ['açık', 'koyu', 'vurgu'];
export const fonts: FontChoice[] = ['modern', 'sistem', 'klasik'];

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export function isLogo(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > LOGO_MAX_CHARS) return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!match || match[2].length % 4 !== 0) return false;
  try {
    const bytes = atob(match[2]);
    if (match[1] === 'png') return bytes.startsWith('\x89PNG\r\n\x1a\n');
    if (match[1] === 'jpeg') return bytes.startsWith('\xff\xd8\xff');
    return bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP';
  } catch { return false; }
}

export function normalizeBranding(b: Partial<Branding> | null | undefined): Branding {
  const x = b ?? {};
  return {
    buttons: buttonStyles.includes(x.buttons!) ? x.buttons! : defaultBranding.buttons,
    buttonFill: fills.includes(x.buttonFill!) ? x.buttonFill! : defaultBranding.buttonFill,
    density: densities.includes(x.density!) ? x.density! : defaultBranding.density,
    cards: cardStyles.includes(x.cards!) ? x.cards! : defaultBranding.cards,
    menu: menus.includes(x.menu!) ? x.menu! : defaultBranding.menu,
    fontScale: fontScales.includes(x.fontScale!) ? x.fontScale! : defaultBranding.fontScale,
    accent: isHex(x.accent) ? x.accent.toLowerCase() : defaultBranding.accent,
    mode: modes.includes(x.mode as ThemeMode) ? x.mode! : defaultBranding.mode,
    radius: radii.includes(x.radius as Radius) ? x.radius! : defaultBranding.radius,
    sidebar: sidebars.includes(x.sidebar as SidebarStyle) ? x.sidebar! : defaultBranding.sidebar,
    font: fonts.includes(x.font as FontChoice) ? x.font! : defaultBranding.font,
    ...(typeof x.brandName === 'string' && x.brandName.trim() ? { brandName: x.brandName.trim().slice(0, 40) } : {}),
    ...(isLogo(x.logo) ? { logo: x.logo } : {}),
    ...(Array.isArray(x.hiddenNav) && x.hiddenNav.some(h => navHrefs.includes(h)) ? { hiddenNav: navHrefs.filter(h => x.hiddenNav!.includes(h)) } : {}),
  };
}

/* ───────── Renk hesapları ───────── */
type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return toHex([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * t) as RGB) };
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const alpha = (hex: string, a: number) => { const [r, g, b] = rgb(hex); return `rgba(${r}, ${g}, ${b}, ${a})` };

/** Açık zeminde okunur kalana kadar koyulaştırır (metin/bağlantı rengi için en az 4.5:1). */
function readableOn(bg: string, color: string, darker: boolean) {
  let c = color;
  for (let i = 0; i < 12 && contrast(bg, c) < 4.5; i++) c = mix(c, darker ? '#000000' : '#ffffff', 0.12);
  return c;
}

/** Vurgu renginden türetilen CSS değişkenleri. Metin kontrastı WCAG AA'yı hedefler. */
export function brandingVars(b: Branding, dark: boolean): Record<string, string> {
  const a = b.accent;
  if (!dark) {
    const ink = readableOn('#ffffff', mix(a, '#000000', 0.28), true);
    const on = contrast(a, '#ffffff') >= 3 ? '#ffffff' : '#141414';
    return {
      '--accent': a, '--accent-hover': mix(a, '#000000', 0.12), '--accent-soft': mix(a, '#ffffff', 0.9), '--accent-line': mix(a, '#ffffff', 0.68),
      '--accent-ink': ink, '--on-accent': on, '--link': readableOn('#faf9f7', mix(a, '#000000', 0.15), true),
      '--focus': a, '--focus-ring': `0 0 0 3px ${alpha(a, 0.18)}`, '--chart-2': mix(a, '#ffffff', 0.45),
    };
  }
  const bright = luminance(a) < 0.12 ? mix(a, '#ffffff', 0.3) : a;
  return {
    '--accent': bright, '--accent-hover': mix(bright, '#ffffff', 0.12), '--accent-soft': mix(bright, '#121110', 0.82), '--accent-line': mix(bright, '#121110', 0.6),
    '--accent-ink': readableOn('#1a1917', mix(bright, '#ffffff', 0.45), false), '--on-accent': contrast(bright, '#ffffff') >= 3 ? '#ffffff' : '#141414',
    '--link': readableOn('#121110', mix(bright, '#ffffff', 0.3), false), '--focus': bright, '--focus-ring': `0 0 0 3px ${alpha(bright, 0.28)}`, '--chart-2': mix(bright, '#121110', 0.4),
  };
}

const radiusVars: Record<Radius, Record<string, string>> = {
  keskin: { '--radius': '3px', '--radius-sm': '2px', '--radius-lg': '5px' },
  standart: {},
  yuvarlak: { '--radius': '12px', '--radius-sm': '9px', '--radius-lg': '18px' },
};
const fontVars: Record<FontChoice, string | null> = {
  modern: null,
  sistem: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
  klasik: "Georgia, 'Times New Roman', 'Noto Serif', serif",
};

function sidebarVars(b: Branding, dark: boolean): Record<string, string> {
  if (b.sidebar === 'koyu') return { '--side': '#1b1d21', '--side-ink': '#c9ccd2', '--side-label': '#7d828c', '--side-active': '#2a2d33', '--side-active-ink': '#ffffff' };
  if (b.sidebar === 'vurgu') {
    const base = dark ? mix(b.accent, '#000000', 0.55) : mix(b.accent, '#000000', 0.35);
    return { '--side': base, '--side-ink': mix(base, '#ffffff', 0.82), '--side-label': mix(base, '#ffffff', 0.55), '--side-active': mix(base, '#ffffff', 0.14), '--side-active-ink': '#ffffff' };
  }
  return {};
}

const block = (selector: string, vars: Record<string, string>) => Object.keys(vars).length ? `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}` : '';

/** Uygulamaya enjekte edilen stil metni. Varsayılan görünümde boş döner (globals.css geçerli kalır). */
export function brandingCss(input: Branding): string {
  const b = normalizeBranding(input);
  const isDefaultColor = b.accent === defaultBranding.accent;
  const font = fontVars[b.font];
  const light = { ...(isDefaultColor ? {} : brandingVars(b, false)), ...radiusVars[b.radius], ...sidebarVars(b, false), ...(font ? { '--font': font } : {}) };
  const dark = { ...(isDefaultColor ? {} : brandingVars(b, true)), ...sidebarVars(b, true) };
  return block(':root', light) + block(':root[data-theme="dark"]', dark);
}

/* ───────── Yerel tema ayrıştırıcı (yapay zekâ çağrısı gerektirmeyen tarifler) ───────── */
const colorWords: [RegExp, string][] = [
  [/lacivert|navy|deniz mavisi/, '#1e3a8a'], [/turkuaz|camgöbeği|cyan/, '#0e8a8a'], [/gök mavi|açık mavi|bebek mavi/, '#2b7bd6'], [/mavi|blue/, '#2459b8'],
  [/zümrüt|koyu yeşil|haki|asker/, '#166534'], [/fıstık|açık yeşil|limon/, '#4d8f12'], [/yeşil|green/, '#1a7a45'],
  [/bordo|şarap|vişne/, '#8b1e3f'], [/kırmızı|red|al renk/, '#c62828'], [/pembe|fuşya|pink/, '#c2185b'],
  [/mor|eflatun|lila|purple|violet/, '#6d3fc0'], [/turuncu|orange|turuncumsu/, '#d9480f'], [/sarı|altın|gold|hardal|yellow/, '#b7791f'],
  [/kahve|kahverengi|toprak|brown/, '#7a4a24'], [/gri|antrasit|füme|gray|grey|gümüş/, '#4b5563'], [/siyah|black|kömür/, '#1f2937'],
];

export interface ThemeSuggestion { patch: Partial<Branding>; understood: string[] }

/** Kısa, bilinen kelimelerden oluşan tarifleri yerelde çözer: "lacivert, koyu menü, yuvarlak köşeler". */
export function parseThemeRequest(text: string): ThemeSuggestion {
  const t = text.toLocaleLowerCase('tr').replace(/\s+/g, ' ');
  const patch: Partial<Branding> = {}; const understood: string[] = [];
  const hex = t.match(/#[0-9a-f]{6}\b/);
  if (hex) { patch.accent = hex[0]; understood.push(`renk ${hex[0]}`); }
  else for (const [re, c] of colorWords) if (re.test(t)) { patch.accent = c; understood.push(`renk ${re.source.split('|')[0]}`); break; }
  const menu = /(menü|kenar|yan çubuk|sidebar)/.test(t);
  if (menu && /(koyu|siyah|karanlık|dark)\s*(menü|kenar|yan)|(menü|kenar)\w*\s*(koyu|siyah|karanlık)/.test(t)) { patch.sidebar = 'koyu'; understood.push('koyu menü'); }
  else if (menu && /(renkli|vurgu|marka renginde|kurumsal renk)/.test(t)) { patch.sidebar = 'vurgu'; understood.push('renkli menü'); }
  else if (menu && /(açık|beyaz)\s*(renk|menü|kenar|yan)|(menü|kenar)\S*\s*(açık|beyaz)/.test(t)) { patch.sidebar = 'açık'; understood.push('açık menü'); }
  // "koyu menü", "koyu yeşil", "açık mavi" tema seçimi sayılmaz.
  const themeText = t.replace(/(koyu|siyah|karanlık|açık|beyaz)\s*(renkli\s*)?(menü|kenar|yan çubuk)|(menü|kenar)\S*\s*(koyu|siyah|karanlık|açık|beyaz)|(koyu|açık)\s*(mavi|yeşil|gri|kırmızı|mor|kahve\S*|turuncu|sarı|pembe)/g, '');
  if (/(koyu|karanlık|gece|dark)/.test(themeText)) { patch.mode = 'dark'; understood.push('koyu tema'); }
  else if (/(açık|aydınlık|light|beyaz)\s*(tema|mod|görünüm|zemin)/.test(themeText)) { patch.mode = 'light'; understood.push('açık tema'); }
  else if (/(sistem|otomatik|cihaz)\S*\s*(tema|mod|görünüm|uy)/.test(t)) { patch.mode = 'system'; understood.push('sisteme uyan tema'); }
  const radiusText = t.replace(/(?:hap|köşeli|standart|yuvarlak|yumuşak)\s*(?:düğme|buton)\S*/g, '');
  if (/(yuvarlak|yumuşak|oval|kavisli)/.test(radiusText)) { patch.radius = 'yuvarlak'; understood.push('yuvarlak köşeler'); }
  else if (/(keskin|köşeli|sert|düz köşe)/.test(radiusText)) { patch.radius = 'keskin'; understood.push('keskin köşeler'); }
  if (/(klasik|serif|resmi yazı|gazete)/.test(t)) { patch.font = 'klasik'; understood.push('klasik yazı'); }
  else if (/(sistem yazı|windows yazı|standart yazı)/.test(t)) { patch.font = 'sistem'; understood.push('sistem yazısı'); }
  else if (/(modern yazı|geist)/.test(t)) { patch.font = 'modern'; understood.push('modern yazı'); }
  if (/(kurumsal|ciddi|resmi|banka)/.test(t) && !patch.accent) { patch.accent = '#1e3a8a'; understood.push('kurumsal lacivert'); }
  if (/(kurumsal|ciddi|resmi)/.test(t) && !patch.radius) patch.radius = 'keskin';
  if (/(sportif|enerjik|dinamik|canlı)/.test(t) && !patch.accent) { patch.accent = '#c62828'; understood.push('enerjik kırmızı'); }
  if (/(^|[^\p{L}])(lüks|premium|şık|elit)(?=$|[^\p{L}])/u.test(t)) { if (!patch.accent) patch.accent = '#1f2937'; if (!patch.sidebar) patch.sidebar = 'koyu'; if (!patch.font) patch.font = 'klasik'; understood.push('premium görünüm'); }
  if (/(doğa|eko|çevreci|elektrikli)/.test(t) && !patch.accent) { patch.accent = '#1a7a45'; understood.push('çevreci yeşil'); }
  const choose = <K extends AppearanceKey>(key: K, value: Branding[K], label: string) => { patch[key] = value; understood.push(label); };
  if (/hap\s*(düğme|buton)|yuvarlak\s*(düğme|buton)/.test(t)) choose('buttons', 'hap', 'hap düğme');
  else if (/köşeli\s*(düğme|buton)/.test(t)) choose('buttons', 'köşeli', 'köşeli düğme');
  else if (/standart\s*(düğme|buton)/.test(t)) choose('buttons', 'standart', 'standart düğme');
  if (/çerçeve(?:li)?\s*(düğme|buton)/.test(t)) choose('buttonFill', 'çerçeve', 'çerçeveli düğme');
  else if (/yumuşak\s*(düğme|buton)/.test(t)) choose('buttonFill', 'yumuşak', 'yumuşak düğme');
  else if (/dolu\s*(düğme|buton)/.test(t)) choose('buttonFill', 'dolu', 'dolu düğme');
  if (/ferah/.test(t)) choose('density', 'ferah', 'ferah aralıklar');
  else if (/sıkışık|sıkı|kompakt/.test(t)) choose('density', 'sıkı', 'sıkı aralıklar');
  else if (/normal\s*(yoğunluk|aralık|boşluk)/.test(t)) choose('density', 'normal', 'normal aralıklar');
  if (/gölgeli\s*kart/.test(t)) choose('cards', 'gölgeli', 'gölgeli kart');
  else if (/çizgili\s*kart/.test(t)) choose('cards', 'çizgili', 'çizgili kart');
  else if (/düz\s*kart/.test(t)) choose('cards', 'düz', 'düz kart');
  if (/dar\s*menü|simgeli\s*menü/.test(t)) choose('menu', 'dar', 'dar menü');
  else if (/geniş\s*menü/.test(t)) choose('menu', 'geniş', 'geniş menü');
  if (/büyük\s*yazı/.test(t)) choose('fontScale', 'büyük', 'büyük yazı');
  else if (/küçük\s*yazı/.test(t)) choose('fontScale', 'küçük', 'küçük yazı');
  else if (/normal\s*yazı/.test(t)) choose('fontScale', 'normal', 'normal yazı');
  return { patch, understood };
}
