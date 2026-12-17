/**
 * Hand-drawn SVG illustrations for dishes and minigame props. Emoji are
 * banned in the UI: they render differently on every OS and turn into
 * empty boxes on systems without a colour emoji font. Every drawing
 * here is a plain inline SVG that inherits the page palette.
 */
export type FoodArtName =
  | 'telur_dadar' | 'ayam_pop' | 'es_teh' | 'rendang' | 'gulai_ikan'
  | 'teh_talua' | 'dendeng' | 'ayam_bakar' | 'soto_padang' | 'gulai_tunjang'
  | 'chili' | 'garlic' | 'onion' | 'meat' | 'chicken' | 'fish' | 'egg' | 'tomato' | 'cabbage'
  | 'lemon' | 'coconut' | 'ice' | 'spoon' | 'flame' | 'steam' | 'pan' | 'pot'

const art: Record<FoodArtName, string> = {
  /* --- dishes --- */
  telur_dadar: `
    <ellipse cx="24" cy="27" rx="17" ry="9" fill="#f2c14e"/>
    <ellipse cx="24" cy="24" rx="16" ry="9" fill="#f7d772"/>
    <ellipse cx="24" cy="22.5" rx="15" ry="8" fill="#fbe08f"/>
    <path d="M12 22c3-4 8-5 12-4s9 2 12-1" stroke="#e0a72f" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M15 25c2.5 2 6 3 9.5 2.5S30 25 33 26" stroke="#e0a72f" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  ayam_pop: `
    <ellipse cx="24" cy="30" rx="14" ry="5" fill="#e8d9a8"/>
    <path d="M14 28c-1-7 4-13 11-13 6 0 10 4 10 9 0 4-3 6-7 6-3 0-5-2-8-2-3 0-5 2-6 0z" fill="#f6e8bd"/>
    <path d="M17 25c1-4 4-7 8-7" stroke="#dcc48c" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="34" cy="31" r="3.4" fill="#c8402c"/>
    <path d="M33 29.6c.6-.8 1.8-.6 2 .3" stroke="#8f2a1c" stroke-width="1" fill="none"/>`,
  es_teh: `
    <path d="M17 13h14l-2 24H19z" fill="#f6ebd3" fill-opacity=".55" stroke="#c9a46a" stroke-width="1.4"/>
    <path d="M18.3 21h11.4l-1.3 15.5H19.6z" fill="#b5762e"/>
    <path d="M18.6 23h10.8M19 27h10M19.4 31h9.2" stroke="#8a5522" stroke-width="1" opacity=".6"/>
    <rect x="20.5" y="22" width="4" height="4" rx="1" fill="#e8f4f6" fill-opacity=".8" transform="rotate(-12 22.5 24)"/>
    <rect x="25" y="26" width="3.6" height="3.6" rx="1" fill="#e8f4f6" fill-opacity=".8" transform="rotate(18 26.8 27.8)"/>
    <path d="M30 10l-3 11" stroke="#3f3a33" stroke-width="1.6" stroke-linecap="round"/>`,
  rendang: `
    <ellipse cx="24" cy="29" rx="15" ry="6" fill="#f6ebd3"/>
    <ellipse cx="24" cy="27.5" rx="13" ry="5" fill="#e8dcc0"/>
    <path d="M13 26c2-6 7-9 11-9s9 3 11 9c-3 3-8 4.5-11 4.5S16 29 13 26z" fill="#6b2d14"/>
    <path d="M16 24c2-4 5-5.5 8-5.5s6 1.5 8 5.5" stroke="#8a3b1e" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="20" cy="25" r="1.3" fill="#a35a2e"/><circle cx="27" cy="24" r="1.1" fill="#a35a2e"/>
    <circle cx="24" cy="27" r="1.2" fill="#a35a2e"/>`,
  gulai_ikan: `
    <ellipse cx="24" cy="27" rx="16" ry="7" fill="#f2d79a"/>
    <ellipse cx="24" cy="25.6" rx="14" ry="6" fill="#e5a823"/>
    <path d="M15 26c3-4 8-5 12-3.5 2 .8 3.5 2 5 3.5-2 2-4 3-6 3.2-4 .4-8-1-11-3.2z" fill="#f6e2b0"/>
    <circle cx="26.5" cy="25" r="1.1" fill="#4a3a22"/>
    <path d="M33 24.5l3-2.5v6z" fill="#f6e2b0"/>
    <path d="M14 21c1.5 1 3 1 4.5 0" stroke="#c98a3a" stroke-width="1.2" fill="none"/>`,
  teh_talua: `
    <path d="M18 15h12l-1.6 22h-8.8z" fill="#f6ebd3" fill-opacity=".5" stroke="#c9a46a" stroke-width="1.4"/>
    <path d="M19.2 22h9.6l-1 13.5h-7.6z" fill="#b4772f"/>
    <path d="M19.6 22c2.4-2.4 6.4-2.4 8.8 0" stroke="#e9cf9b" stroke-width="2" fill="none"/>
    <circle cx="21.5" cy="20.6" r="1.2" fill="#f6ebd3"/><circle cx="24.5" cy="19.8" r="1.5" fill="#f6ebd3"/>
    <circle cx="27" cy="20.8" r="1.1" fill="#f6ebd3"/>
    <path d="M30 12l-3 10" stroke="#3f3a33" stroke-width="1.6" stroke-linecap="round"/>`,
  dendeng: `
    <path d="M12 23c4-3 9-3 13-1s8 2 11-1c-1 6-5 9-11 9s-13-2-13-7z" fill="#8f2a1c"/>
    <path d="M15 24c4-2 8-1 11 1s6 1 8 0" stroke="#a8261d" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="19" cy="23" r="1.2" fill="#5e1a11"/><circle cx="25" cy="25" r="1.1" fill="#5e1a11"/>
    <circle cx="31" cy="23" r="1.2" fill="#5e1a11"/>
    <path d="M16 30c3 1.5 6 2 9 1.5" stroke="#5e1a11" stroke-width="1.2" fill="none"/>`,
  ayam_bakar: `
    <path d="M14 30c-2-6 2-13 9-14 6-1 11 3 11 9 0 5-4 8-9 8-4 0-7-1-11-3z" fill="#8a4a22"/>
    <path d="M17 27c-1-4 2-9 7-10s8 2 8 6" stroke="#a85f2c" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M15 33l6 3M37 31l-6 4" stroke="#5e3216" stroke-width="2" stroke-linecap="round"/>
    <circle cx="22" cy="24" r="1.1" fill="#3f2210"/><circle cx="28" cy="22.5" r="1" fill="#3f2210"/>
    <path d="M12 35h24" stroke="#c9a46a" stroke-width="1.6" stroke-linecap="round"/>`,
  soto_padang: `
    <path d="M11 22h26a13 13 0 0 1-26 0z" fill="#f6ebd3" stroke="#c9a46a" stroke-width="1.4"/>
    <path d="M13 24h22a11 11 0 0 1-22 0z" fill="#c98a3a"/>
    <ellipse cx="24" cy="24.5" rx="9" ry="2.4" fill="#e5b25e"/>
    <path d="M17 24c1.5-2 3-2 4.5 0M26 24c1.5-2 3-2 4.5 0" stroke="#f6ebd3" stroke-width="1.6" fill="none"/>
    <path d="M15 33h18" stroke="#c9a46a" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M27 15c1-2 0-3 1-5" stroke="#d8cbb0" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".9"/>`,
  gulai_tunjang: `
    <ellipse cx="24" cy="29" rx="15" ry="6" fill="#f6ebd3"/>
    <ellipse cx="24" cy="27.5" rx="13" ry="5" fill="#e0cba6"/>
    <path d="M13 26c2-5 6-8 11-8s9 3 11 8c-3 2.5-7 4-11 4s-8-1.5-11-4z" fill="#9a5a24"/>
    <path d="M17 24c2-3 4.5-4 7-4s5 1 7 4" stroke="#b87333" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="21" cy="25.5" r="1.2" fill="#c98a3a"/><circle cx="27" cy="26" r="1.1" fill="#c98a3a"/>`,

  /* --- ingredients --- */
  chili: `
    <path d="M27 12c-1 4-4 7-8 11-3 3-5 7-3 9 3 3 11-1 14-6 3-5 2-10-1-13z" fill="#c8402c"/>
    <path d="M27 12c0-2 1-3 3-3" stroke="#4f7a35" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M19 26c3-2 5-5 6-8" stroke="#a32a1c" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  garlic: `
    <path d="M24 12c4 0 6 3 8 7s3 9 0 12-11 3-15-1-3-10 0-14 4-4 7-4z" fill="#f4ead6"/>
    <path d="M24 13v18M19 19c-2 4-2 9 1 11M29 19c2 4 2 9-1 11" stroke="#d9c9a8" stroke-width="1.2" fill="none"/>
    <path d="M24 12c0-2 .6-3 1.6-4" stroke="#9aa87a" stroke-width="1.8" stroke-linecap="round"/>`,
  onion: `
    <path d="M24 14c5 0 10 6 10 12s-4 9-10 9-10-3-10-9 5-12 10-12z" fill="#c98a4a"/>
    <path d="M24 15c-3 4-5 8-5 11s2 6 5 6 5-3 5-6-2-7-5-11z" fill="#e0aa70"/>
    <path d="M24 14c-1-3 0-5 2-6" stroke="#7a8a4a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  meat: `
    <path d="M13 24c1-6 6-10 12-9 7 1 11 6 10 12-1 5-6 8-12 7-7-1-11-5-10-10z" fill="#a8261d"/>
    <path d="M17 23c1-3 4-5 8-4.5" stroke="#c8402c" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="27" cy="26" r="1.6" fill="#f0d8c8"/><circle cx="22" cy="29" r="1.3" fill="#f0d8c8"/>`,
  chicken: `
    <path d="M14 30c-2-6 2-13 9-14 6-1 11 3 11 9 0 5-4 8-9 8-4 0-7-1-11-3z" fill="#e0b57a"/>
    <path d="M17 27c-1-4 2-9 7-10s8 2 8 6" stroke="#c99a5c" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M15 33l6 3" stroke="#8a6a3a" stroke-width="2.4" stroke-linecap="round"/>`,
  fish: `
    <path d="M12 25c5-6 13-7 19-3 2 1.3 3.4 2.6 5 4.3-1.6 1.7-3 3-5 4.3-6 4-14 3-19-3z" fill="#7fa8bf"/>
    <path d="M36 21.5l4-2.5v11l-4-2.5z" fill="#7fa8bf"/>
    <circle cx="17" cy="24.5" r="1.4" fill="#22333d"/>
    <path d="M20 28c4 1 8 1 12-1" stroke="#5e8aa3" stroke-width="1.4" fill="none"/>`,
  egg: `
    <path d="M24 12c5 0 9 8 9 13a9 9 0 0 1-18 0c0-5 4-13 9-13z" fill="#f6ebd3"/>
    <path d="M20 22c-1 3-1 6 .6 8" stroke="#e0d2b4" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="24" cy="27" rx="5" ry="4" fill="#f2c14e"/>`,
  tomato: `
    <circle cx="24" cy="26" r="11" fill="#c8402c"/>
    <path d="M24 15c-1 3-2 4-5 4 2 2 3 3 3 5 1-2 2-3 4-3-2-2-2-4-2-6z" fill="#4f7a35"/>
    <path d="M18 22c-1 2-1 5 0 7" stroke="#a32a1c" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  cabbage: `
    <circle cx="24" cy="26" r="11" fill="#9ec27a"/>
    <path d="M24 16c-4 2-6 6-6 10s3 7 6 7 6-3 6-7-2-8-6-10z" fill="#c2dba4"/>
    <path d="M24 17c0 6 0 11 0 16" stroke="#7fa85c" stroke-width="1.2" fill="none"/>`,
  lemon: `
    <ellipse cx="24" cy="25" rx="11" ry="9" fill="#f2d24e"/>
    <path d="M13 25c-2 0-3 0-4 0 1-2 2-2 4-2M35 25c2 0 3 0 4 0-1-2-2-2-4-2" fill="#f2d24e"/>
    <path d="M18 21c2-2 5-2.5 8-1.5" stroke="#d9b52e" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  coconut: `
    <circle cx="24" cy="26" r="11" fill="#8a5a34"/>
    <path d="M24 17c-3 3-4 6-4 9s1 7 4 9M24 17c3 3 4 6 4 9s-1 7-4 9" stroke="#6b4326" stroke-width="1.4" fill="none"/>
    <circle cx="20" cy="22" r="1" fill="#e8dcc0"/><circle cx="28" cy="22" r="1" fill="#e8dcc0"/>`,
  ice: `
    <rect x="15" y="18" width="9" height="9" rx="2" fill="#dff1f5" stroke="#a8cdd6" stroke-width="1.2" transform="rotate(-12 19.5 22.5)"/>
    <rect x="24" y="24" width="8" height="8" rx="2" fill="#eaf7fa" stroke="#a8cdd6" stroke-width="1.2" transform="rotate(14 28 28)"/>`,
  spoon: `
    <ellipse cx="28" cy="18" rx="5" ry="6.5" fill="#d9d2c4" stroke="#a89e8c" stroke-width="1.2"/>
    <path d="M26 23l-8 13" stroke="#b8ae9c" stroke-width="2.6" stroke-linecap="round"/>`,
  flame: `
    <path d="M24 10c2 6 8 8 8 15a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-4 0-8 1-12z" fill="#e8703a"/>
    <path d="M24 22c1 3 4 4 4 8a4 4 0 0 1-8 0c0-3 2-5 4-8z" fill="#f2c14e"/>`,
  steam: `
    <path d="M18 30c-2-4 2-6 0-10s2-6 0-8M24 30c-2-4 2-6 0-10s2-6 0-8M30 30c-2-4 2-6 0-10s2-6 0-8" stroke="#b9c9d2" stroke-width="2" fill="none" stroke-linecap="round" opacity=".85"/>`,
  pan: `
    <ellipse cx="22" cy="26" rx="13" ry="8" fill="#3f3a33"/>
    <ellipse cx="22" cy="25" rx="11" ry="6.4" fill="#5c554b"/>
    <path d="M34 23l9-3" stroke="#3f3a33" stroke-width="3" stroke-linecap="round"/>`,
  pot: `
    <path d="M12 22h24v9a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" fill="#5c554b"/>
    <path d="M10 22h28" stroke="#3f3a33" stroke-width="3" stroke-linecap="round"/>
    <path d="M16 18c1-3-1-5 0-8M24 18c1-3-1-5 0-8M32 18c1-3-1-5 0-8" stroke="#b9c9d2" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".8"/>`,
}

export function FoodArt({ name, className }: { name: FoodArtName; className?: string }) {
  // The markup above is a static local constant, never user input, so
  // injecting it as inner SVG is safe and keeps the drawings readable
  // as plain markup instead of nested JSX.
  return (
    <svg className={className ?? 'food-art'} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g dangerouslySetInnerHTML={{ __html: art[name] ?? art.telur_dadar }} />
    </svg>
  )
}
