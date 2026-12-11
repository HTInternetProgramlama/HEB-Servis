'use client';
import { AssistantWidget } from './assistant-widget';
import { detailHref } from '@/lib/routes';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useStore } from './store';
import { Icon, type IconName } from './icons';
import { Avatar } from './ui';
import { Plate } from './vehicle-identity';
import { Logo } from './brand-logo';
import { useBranding } from './brand-theme';
export { Logo } from './brand-logo';
import { can, dueReminders, roleLabel, type Permission } from '@/lib/rules';
import { fmtLongDate, fold, normalizePlate, today } from '@/lib/format';

interface NavItem { href: string; label: string; icon: IconName; perm?: Permission; badge?: number; tech?: boolean; hot?: boolean }
interface Section { label: string; icon: IconName; pages: NavItem[] }

export function Loading() {
  return (
    <div className="boot">
      <Logo />
      <div className="boot-status" role="status">
        <span className="boot-indicator" aria-hidden="true"><Icon name="gauge" size={24} /></span>
        <span>Atölye hazırlanıyor…</span>
      </div>
    </div>
  );
}

export function StaffShell({ children }: { children: React.ReactNode }) {
  const { state, actor, ready, logout, loadError } = useStore();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const branding = useBranding();
  const [lastSection, setLastSection] = useState<string | undefined>(() => { try { return sessionStorage.getItem('heb-section') ?? undefined } catch { return undefined } });
  const rememberSection = (label: string) => { setLastSection(label); try { sessionStorage.setItem('heb-section', label) } catch { /* gizli mod */ } };

  useEffect(() => {
    if (!ready) return;
    if (!actor) router.replace('/giris');
    else if (actor.role === 'customer') router.replace('/portal');
  }, [ready, actor, router]);
  useEffect(() => setMenu(false), [path]);

  const counts = useMemo(() => {
    if (!state) return { requests: 0, approvals: 0, reminders: 0 };
    return {
      requests: state.appointments.filter(a => a.status === 'Bekliyor').length,
      approvals: state.jobs.filter(j => j.estimates.at(-1)?.status === 'Gönderildi').length,
      reminders: dueReminders(state).filter(r => !r.hasAppointment).length,
    };
  }, [state]);

  if (!ready || !state || !actor || actor.role === 'customer') return <Loading />;
  const active = (href: string) => href === '/' ? path === '/' : path.startsWith(href);

  // Menü 8 bölüm; benzer sayfalar bölüm içinde sekme olarak durur (sayfa adresleri değişmedi).
  const sections: Section[] = [
    { label: 'Genel bakış', icon: 'dashboard', pages: [{ href: '/', label: 'Genel bakış', icon: 'dashboard', tech: true }] },
    { label: 'Randevular', icon: 'calendar', pages: [
      { href: '/randevular', label: 'Randevu takvimi', icon: 'calendar', perm: 'appointment.manage', badge: counts.requests, hot: true },
      { href: '/hatirlatmalar', label: 'Bakım hatırlatmaları', icon: 'bell', perm: 'reminder.write', badge: counts.reminders },
    ] },
    { label: 'Atölye', icon: 'wrench', pages: [
      { href: '/atolye', label: 'Atölye panosu', icon: 'board', tech: true },
      { href: '/is-emirleri', label: 'İş emirleri', icon: 'wrench', tech: true },
      { href: '/teklifler', label: 'Teklif onayları', icon: 'receipt', perm: 'estimate.write', badge: counts.approvals, hot: true },
      { href: '/araclar', label: 'Araç dosyaları', icon: 'car', tech: true },
    ] },
    { label: 'Müşteri ve araçlar', icon: 'users', pages: [
      { href: '/musteriler', label: 'Müşteriler', icon: 'users', perm: 'customer.write' },
      { href: '/araclar', label: 'Araçlar', icon: 'car', tech: true },
    ] },
    { label: 'Kasa ve raporlar', icon: 'wallet', pages: [
      { href: '/tahsilat', label: 'Tahsilat', icon: 'wallet', perm: 'payment.read' },
      { href: '/raporlar', label: 'Raporlar', icon: 'chart', perm: 'reports.read' },
    ] },
    { label: 'Hizmet ve stok', icon: 'package', pages: [
      { href: '/katalog', label: 'Hizmetler ve fiyatlar', icon: 'package', perm: 'estimate.write' },
      { href: '/stok', label: 'Stok takibi', icon: 'package', perm: 'estimate.write' },
    ] },
    { label: 'Ekip', icon: 'star', pages: [{ href: '/teknisyen-rozetleri', label: 'Teknisyen başarıları', icon: 'star', tech: true }] },
    { label: 'Ayarlar', icon: 'settings', pages: [
      { href: '/ayarlar', label: 'Ayarlar ve personel', icon: 'settings', perm: 'settings.write' },
      { href: '/yapay-zeka', label: 'Yapay zekâ', icon: 'chat', perm: 'inspection.write' },
      { href: '/gunluk', label: 'İşlem günlüğü', icon: 'history', perm: 'audit.read' },
    ] },
  ];
  const permitted = (i: NavItem) => i.perm ? can(actor, i.perm) : !!i.tech;
  // Komut paletinde yetkili tüm sayfalar aranır (gizlenenler dahil).
  const seen = new Set<string>();
  const allowed = sections.map(x => [x.label, x.pages.filter(permitted).filter(p => !seen.has(p.href) && !!seen.add(p.href))] as [string, NavItem[]]).filter(([, items]) => items.length);
  // Firma görünümünde gizlenen sayfalar yalnız menüden çıkar; yetki aynı kalır. Açık sayfa ve bekleyen işi olan sayfa gösterilir.
  const hidden = new Set<string>(branding.hiddenNav ?? []);
  const shown = (i: NavItem) => !hidden.has(i.href) || active(i.href) || !!i.badge;
  const visible = sections.map(x => ({ ...x, pages: x.pages.filter(permitted).filter(shown) })).filter(x => x.pages.length);
  // Bir sayfa birden çok bölümde olabilir (Araçlar: Atölye ve Müşteri ve araçlar). Kullanıcı hangi bölümden geldiyse o açık kalır.
  const matches = visible.filter(x => x.pages.some(p => active(p.href)));
  const current = matches.find(x => x.label === lastSection) ?? matches[0];

  return <div className={'shell ' + (menu ? 'menu-open' : '')}>
    <aside className="sidebar">
      <div className="side-top"><Link href="/" aria-label="Genel bakış"><Logo /></Link></div>
      <div className="side-branch"><Icon name="building" size={15} /><div><strong>{state.settings.company.branch}</strong><small>{state.settings.company.address.split(',').at(-1)?.trim()}</small></div></div>
      <nav className="side-nav">
        {visible.map(x => { const on = x === current, badge = x.pages.reduce((n, p) => n + (p.badge ?? 0), 0), hot = x.pages.some(p => p.hot && p.badge);
          return <Link key={x.label} href={x.pages[0].href} onClick={() => rememberSection(x.label)} title={x.label} aria-label={x.label} className={'side-link ' + (on ? 'active' : '')} aria-current={on ? 'page' : undefined}>
            <Icon name={x.icon} size={17} /><span>{x.label}</span>{!!badge && <em className={'side-badge ' + (hot ? 'hot' : '')}>{badge}</em>}
          </Link> })}
      </nav>
      <div className="side-foot">
        <div className="side-user"><Avatar name={actor.name} size={30} /><div><strong>{actor.name}</strong><small>{roleLabel[actor.role]}</small></div>
          <button className="icon-btn" onClick={async () => { await logout(); router.replace('/giris') }} aria-label="Oturumu kapat" title="Oturumu kapat"><Icon name="logout" size={16} /></button></div>
      </div>
    </aside>
    <button className="scrim" aria-label="Menüyü kapat" onClick={() => setMenu(false)} />
    <div className="main">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-label="Menü" aria-expanded={menu}><Icon name="menu" size={18} /></button>
        <CommandPalette groups={allowed} />
        <div className="top-right">
          <span className="top-date">{fmtLongDate(today())}</span>
          <EasyToggle />
          <ThemeToggle />
        </div>
      </header>
      {loadError && <div className="banner warn"><Icon name="alert" size={15} />{loadError}</div>}
      <main className="content">
        {current && current.pages.length > 1 && <nav className="section-tabs" aria-label={current.label}>
          {current.pages.map(p => <Link key={p.href} href={p.href} className={active(p.href) ? 'active' : ''} aria-current={active(p.href) ? 'page' : undefined}>
            {p.label}{!!p.badge && <em className={'side-badge ' + (p.hot ? 'hot' : '')}>{p.badge}</em>}</Link>)}
        </nav>}
        {children}
      </main>
    </div>
    <AssistantWidget />
  </div>;
}

interface PaletteItem { key: string; group: string; icon: IconName; title: React.ReactNode; label: string; sub?: string; run: () => void }

function setTheme(next?: 'light' | 'dark') {
  const t = next ?? (document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('heb-theme', t) } catch { /* private mode */ }
}

/** Kolay görünüm: açıklama yazılarını gizler, yazıyı ve dokunma alanlarını büyütür. Bu cihaza özel. */
function EasyToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(document.documentElement.dataset.easy === '1'), []);
  const toggle = () => { const next = !on; setOn(next); document.documentElement.dataset.easy = next ? '1' : '0'; try { localStorage.setItem('heb-easy', next ? '1' : '0') } catch { /* gizli mod */ } };
  return <button type="button" className={'btn sm easy-toggle ' + (on ? 'active' : '')} onClick={toggle} aria-pressed={on} title="Açıklama yazılarını gizler, yazıları büyütür">
    <span aria-hidden="true" className="easy-aa">Aa</span>{on ? 'Kolay görünüm açık' : 'Kolay görünüm'}</button>;
}

export function ThemeToggle() {
  return <button type="button" className="icon-btn" onClick={() => setTheme()} aria-label="Açık/koyu tema" title="Açık/koyu tema">
    <Icon name="moon" size={17} className="theme-icon-light" /><Icon name="sun" size={17} className="theme-icon-dark" />
  </button>;
}

function CommandPalette({ groups }: { groups: [string, NavItem[]][] }) {
  const { state, actor, logout } = useStore();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setOpen(true) }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { setQ(''); setSel(0); d.showModal() }
    if (!open && d.open) d.close();
  }, [open]);
  const items = useMemo(() => {
    if (!state || !actor) return [] as PaletteItem[];
    const go = (href: string) => () => router.push(href);
    const term = fold(q.trim()), plate = normalizePlate(q), digits = q.replace(/\D/g, '');
    const found: PaletteItem[] = [];
    if (term.length >= 2) {
      for (const j of state.jobs) {
        const v = state.vehicles.find(x => x.id === j.vehicleId);
        if (fold(j.no).includes(term) || (v && plate && normalizePlate(v.plate).includes(plate)))
          found.push({ key: 'j' + j.id, group: 'İş emirleri', icon: 'wrench', label: j.no, title: <><b className="mono">{j.no}</b>{v && <Plate value={v.plate} size="sm" />}</>, sub: `${v ? v.brand + ' ' + v.model + ' · ' : ''}${j.status}`, run: go(detailHref('/is-emirleri/detay', j.id)) });
      }
      for (const v of state.vehicles)
        if ((plate && normalizePlate(v.plate).includes(plate)) || fold(v.brand + ' ' + v.model).includes(term) || v.vin.toLowerCase().includes(term))
          found.push({ key: 'v' + v.id, group: 'Araçlar', icon: 'car', label: v.plate, title: <Plate value={v.plate} size="sm" />, sub: `${v.brand} ${v.model} · ${v.year}`, run: go(detailHref('/araclar/detay', v.id)) });
      if (can(actor, 'customer.write')) for (const c of state.customers)
        if (fold(c.name).includes(term) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits)) || fold(c.no).includes(term))
          found.push({ key: 'c' + c.id, group: 'Müşteriler', icon: 'user', label: c.name, title: <b>{c.name}</b>, sub: `${c.no} · ${c.phone}`, run: go(detailHref('/musteriler/detay', c.id)) });
    }
    const actions: PaletteItem[] = [];
    if (can(actor, 'job.create')) actions.push({ key: 'a-intake', group: 'Komutlar', icon: 'plus', label: 'Yeni araç kabul iş emri', title: 'Yeni araç kabul', sub: 'İş emri aç', run: go('/is-emirleri?yeni=1') });
    if (can(actor, 'appointment.manage')) actions.push({ key: 'a-appt', group: 'Komutlar', icon: 'calendar', label: 'Randevu takvimi', title: 'Randevu takvimini aç', run: go('/randevular') });
    actions.push({ key: 'a-theme', group: 'Komutlar', icon: 'moon', label: 'Tema açık koyu karanlık', title: 'Açık/koyu temaya geç', run: () => setTheme() });
    actions.push({ key: 'a-out', group: 'Komutlar', icon: 'logout', label: 'Oturumu kapat çıkış', title: 'Oturumu kapat', run: () => { void logout().then(() => router.replace('/giris')) } });
    const pages: PaletteItem[] = groups.flatMap(([g, entries]) => entries.map(i => ({ key: 'p' + i.href, group: 'Sayfalar', icon: i.icon, label: i.label, title: i.label, sub: g, run: go(i.href) })));
    const match = (i: PaletteItem) => !term || fold(i.label + ' ' + (i.sub ?? '')).includes(term);
    return [...found.slice(0, 12), ...actions.filter(match), ...pages.filter(match)];
  }, [state, actor, q, groups, router, logout]);
  useEffect(() => { list.current?.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' }) }, [sel]);
  const choose = (i?: PaletteItem) => { if (!i) return; setOpen(false); i.run() };
  const rows: React.ReactNode[] = [];
  items.forEach((i, n) => {
    if (n === 0 || items[n - 1].group !== i.group) rows.push(<div key={'g' + i.group} className="cmdk-group">{i.group}</div>);
    rows.push(<button key={i.key} type="button" role="option" aria-selected={n === sel} className={'cmdk-item ' + (n === sel ? 'on' : '')} onMouseMove={() => setSel(n)} onClick={() => choose(i)}>
      <Icon name={i.icon} size={16} /><span className="title-row">{i.title}</span>{i.sub && <small>{i.sub}</small>}
    </button>);
  });
  return <>
    <button type="button" className="global-search" onClick={() => setOpen(true)} aria-label="Ara veya komut çalıştır">
      <Icon name="search" size={15} /><span>Plaka, iş emri, müşteri ara veya komut çalıştır</span><kbd>Ctrl K</kbd>
    </button>
    <dialog ref={ref} className="cmdk" aria-label="Komut paleti" onClose={() => setOpen(false)} onClick={e => { if (e.target === ref.current) setOpen(false) }}>
      {open && <>
        <div className="cmdk-input"><Icon name="search" size={17} />
          <input autoFocus value={q} placeholder="Ne arıyorsunuz?" aria-label="Arama" aria-controls="cmdk-list"
            onChange={e => { setQ(e.target.value); setSel(0) }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(items.length - 1, s + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)) }
              if (e.key === 'Enter') { e.preventDefault(); choose(items[sel]) }
            }} />
          <kbd className="kbd">Esc</kbd>
        </div>
        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
          {rows}
          {!items.length && <div className="search-none">“{q}” için sonuç bulunamadı.</div>}
        </div>
        <div className="cmdk-foot"><span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> gezin</span><span><kbd className="kbd">Enter</kbd> aç</span><span><kbd className="kbd">Esc</kbd> kapat</span></div>
      </>}
    </dialog>
  </>;
}
