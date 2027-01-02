// Trazos propios sobre una rejilla de 24×24.
const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  bell: 'M18 9a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 4-6 8-6s8 2 8 6',
  users:
    'M9 5a4 4 0 100 8 4 4 0 000-8zM2 21c0-4 3-6 7-6s7 2 7 6M16 5a4 4 0 010 8M18 15c3 1 4 3 4 6',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  hash: 'M9 3L7 21M17 3l-2 18M4 9h17M3 15h17',
  settings:
    'M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 100 4 2 2 0 000-4zM8 15a2 2 0 100 4 2 2 0 000-4z',
  logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  reply:
    'M12 4c5 0 9 3.3 9 7.5S17 19 12 19c-1 0-2-.1-2.9-.4L4 20l1.4-4C4 14.700 3 13.2 3 11.500 3 7.300 7 4 12 4z',
  heart:
    'M12 20s-8-4.9-8-11a4.500 4.500 0 018-2.800A4.500 4.500 0 0120 9c0 6.1-8 11-8 11z',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01',
  smile: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 14s1.500 2 4 2 4-2 4-2M9 9h.01M15 9h.01',
  back: 'M19 12H5M11 6l-6 6 6 6',
  forward: 'M5 12h14M13 6l6 6-6 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5',
  link: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1',
  globe:
    'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  palette:
    'M12 3a9 9 0 100 18c2 0 2-2 1-3s0-3 2-3h3c2 0 3-1 3-3 0-5-4-9-9-9zM7 11h.01M10 7h.01M15 8h.01',
  check: 'M5 13l4 4L19 7',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  userPlus: 'M9 4a4 4 0 100 8 4 4 0 000-8zM2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6',
  at: 'M12 8a4 4 0 100 8 4 4 0 000-8zM16 8v5c0 4 5 4 5-1a9 9 0 10-4 7.500',
  warning: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  close: 'M6 6l12 12M18 6L6 18',
  eyeOff:
    'M4 4l16 16M9.5 5.4A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.700M6 6.800C3.500 8.500 2 12 2 12s4 7 10 7a10 10 0 004.500-1M9.900 10a3 3 0 004.100 4.100',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  plus: 'M12 5v14M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  down: 'M6 9l6 6 6-6',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  pin: 'M9 3h6l-1 6 4 4H6l4-4zM12 13v8',
  poll: 'M5 5v14M5 7h13M5 12h8M5 17h11',
  monitor: 'M3 5h18v11H3zM8 20h8M12 16v4',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z',
  repeat: 'M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  quote: 'M4 7h6v6c0 2.500-2 4.500-5 5M14 7h6v6c0 2.500-2 4.500-5 5M4 7v6h6M14 7v6h6',
  thread: 'M6 4v16M6 8h8M6 16h8M18 8h.01M18 16h.01',
} as const;

export type IconName = keyof typeof PATHS;

/** Decorativo: siempre va junto a un texto. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
