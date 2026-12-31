import type { Platform } from './archive'

const paths = {
  clock: <><circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/></>,
  globe: <><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/></>,
  expand: <path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>,
  gallery: <><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></>,
  timeline: <><path d="M6 3v2m0 4v6m0 4v2M12 7h9m-9 10h9"/><circle cx="6" cy="7" r="2.3"/><circle cx="6" cy="17" r="2.3"/></>,
  search: <><circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/></>,
  sun: <><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z"/>,
  stack: <><path d="m3 7 9-5 9 5-9 5ZM3 12l9 5 9-5M3 17l9 5 9-5"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 5-5 3 3 5-6 4 4"/></>,
  users: <><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1m0-15a3.5 3.5 0 0 1 0 6.5m2 3a6 5 0 0 1 4 5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4m10-4v4"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  sort: <path d="M4 6h10M4 11h7m-7 5h4m9-10v14m-4-4 4 4 4-4"/>,
  heart: <path d="M12 21 3.8 12.6C-1.8 6.7 6.3-.7 12 5.8 17.7-.7 25.8 6.7 20.2 12.6Z"/>,
  multiple: <><rect x="7.5" y="3" width="13.5" height="13.5" rx="2.5"/><path d="M3 8v10a3 3 0 0 0 3 3h10"/></>,
  left: <path d="m15 5-7 7 7 7"/>,
  right: <path d="m9 5 7 7-7 7"/>,
  close: <path d="m5 5 14 14M19 5 5 19"/>,
  external: <path d="M13 4h7v7m0-7L10 14m0-9H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>,
  bookmarks: <path d="M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5Z"/>,
  views: <><path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  reposts: <path d="M3 13V8a2 2 0 0 1 2-2h14m-3-3 3 3-3 3m5 2v5a2 2 0 0 1-2 2H5m3 3-3-3 3-3"/>,
  coins: <><circle cx="12" cy="12" r="9"/><path d="M9 9h6v6H9Z"/></>,
  sparkle: <path d="M10 4q.5 8 8 9-7.5 1-8 9-1-8-8-9 7-1 8-9Zm9-3v6m-3-3h6"/>,
  up: <path d="M12 21V3M5 10l7-7 7 7"/>,
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const logos = {
  discord: <text x="4" y="20" fontSize="21" fontWeight="bold" fill="currentColor">D</text>,
  vgen: <text x="4" y="20" fontSize="21" fontWeight="bold" fill="currentColor">V</text>,
  skeb: <text x="4" y="20" fontSize="21" fontWeight="bold" fill="currentColor">S</text>,
  pixiv: <><rect width="24" height="24" rx="6" fill="#159bfa"/><path fill="#fff" fillRule="evenodd" d="M4 9C6 3 20 1 20 10c0 5-5 7-10 6v4H7V9h3v5c4 1 7-1 7-4 0-5-9-5-11 0Z"/></>,
  x: <path fill="currentColor" d="M2 2h6.4l5.2 7 6.1-7h2.1l-7.2 8.4L22.5 22h-6.3l-5.8-8-6.9 8H1.2l8.1-9.5Zm3.1 1.6L17 20.4h2.4L7.6 3.6Z"/>,
  bilibili: <g stroke="#ff78a5" strokeWidth="2.4" fill="none" strokeLinecap="round"><rect x="2" y="6.5" width="20" height="14.5" rx="4"/><path d="m6 2 4 4m8-4-4 4m-6 6v3m8-3v3"/></g>,
  telegram: <><circle cx="12" cy="12" r="12" fill="#30abe7"/><path fill="white" d="m4.3 11.3 14-5.5q1.4-.6 1 1l-2.2 11q-.2 1.3-1.5.5l-5.2-3.8q-.6-.5.2-1.3l5-4.7-7.2 4.4-4.1-1q-.7-.3 0-.6Z"/></>,
}
export function PlatformIcon({ platform, size = 17 }: { platform: Platform, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{logos[platform]}</svg>
}
export function PixelHeart({ broken = false }: { broken?: boolean }) {
  return <svg viewBox="0 0 13 12" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M1 2h1V1h3v1h1v1h1V2h1V1h3v1h1v1h1v4h-1v1h-1v1h-1v1H9v1H8v1H5v-1H4v-1H3V9H2V8H1V7H0V3h1Z"/>
    <path fill="#fff" opacity=".7" d="M2 3h2v1H3v1H2z"/>
    <path fill="#7f103f" opacity=".35" d="M12 4h1v3h-1v1h-1v1h-1v1H9v1H8v1H5v-1h2v-1h1V9h1V8h1V7h1V6h1Z"/>
    {broken && <path fill="#301427" d="M6 2h2v2H7v1H6v1h2v2H7v2H6v1H5V9h1V7H4V5h1V4h1Z"/>}
  </svg>
}
