/** Minimal inline SVG line icons (24x24, stroke). No emoji in chrome UI. */
const paths: Record<string, string> = {
  home: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9c0-3 2.7-5 6-5s6 2 6 5M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 15.3c2 .7 3.5 2.4 3.5 4.7',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0-3a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  wallet: 'M4 7a2 2 0 0 1 2-2h12v3M4 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2zm13 7.5h.01',
  flag: 'M5 21V4m0 1h12l-2.5 3.5L17 12H5',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zm0 0v14m6-12v14',
  menu: 'M4 7h16M4 12h16M4 17h16',
  cash: 'M12 3v18M16.5 6.5c-.8-1-2.5-1.5-4.5-1.5-2.8 0-4.5 1.3-4.5 3.2 0 4.4 9.4 2.3 9.4 6.4 0 2-2 3.4-4.9 3.4-2.2 0-4-.8-4.9-2',
  briefcase: 'M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM9 8V6a3 3 0 0 1 6 0v2m-11 5h16',
  chat: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4z',
  cart: 'M3 4h2l2.4 12.2A1.5 1.5 0 0 0 8.9 17.5h8.9a1.5 1.5 0 0 0 1.5-1.2L21 8H6m3 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  bank: 'M3 9l9-6 9 6M5 9v9m4.5-9v9m5-9v9M19 9v9M3 21h18M3 18h18',
  chart: 'M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-8',
  play: 'M7 5l12 7-12 7z',
  pause: 'M8 5v14M16 5v14',
  fast: 'M5 6l7 6-7 6zM13 6l7 6-7 6z',
  star: 'M12 4l2.3 4.9 5.2.7-3.8 3.6 1 5.2L12 15.9l-4.7 2.5 1-5.2L4.5 9.6l5.2-.7z',
  bowl: 'M4 12h16a8 8 0 0 1-16 0zM8 8c1-2 3-2 4 0M13 8c1-2 3-2 4 0M6 21h12',
  bolt: 'M13 2L5 13h5l-1 9 8-11h-5z',
  alert: 'M12 4l9 16H3zM12 10v4m0 3v.01',
  bell: 'M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6M10.3 20a2 2 0 0 0 3.4 0',
  check: 'M4 12.5l5 5L20 6.5',
  close: 'M6 6l12 12M18 6L6 18',
}
export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? paths.home} />
    </svg>
  )
}
