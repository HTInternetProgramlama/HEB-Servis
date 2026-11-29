import { appearanceOptions, defaultBranding } from './branding';
// Sunucu bileşeni (layout) de kullanır: 'use client' modülüne konmamalı.
export const BRAND_CACHE = 'heb-brand';
/** İlk boyamadan önce çalışan betik: önbellekteki görünüm ve tema. */
export const brandBootScript = `try{var d=document.documentElement,b=JSON.parse(localStorage.getItem('${BRAND_CACHE}')||'null'),t=localStorage.getItem('heb-theme');if(b){if(b.css){var s=document.createElement('style');s.id='heb-brand-style';s.textContent=b.css;document.head.appendChild(s)}if(b.sidebar&&b.sidebar!=='açık')d.dataset.sidebar=b.sidebar;var opts=${JSON.stringify(appearanceOptions)},defs=${JSON.stringify(defaultBranding)};Object.keys(opts).forEach(function(k){if(opts[k].includes(b[k])&&b[k]!==defs[k])d.dataset[k]=b[k];else delete d.dataset[k]})}if(t!=='light'&&t!=='dark')t=b&&(b.mode==='light'||b.mode==='dark')?b.mode:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');d.dataset.theme=t}catch(e){}`;
