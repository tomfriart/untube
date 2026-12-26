/** The few signs of the Kids look: large, filled and round, in every theme. Decoration only. */
const PICS = {
  play: <path d="M31 21.5v57a7 7 0 0 0 10.6 6l46-28.5a7 7 0 0 0 0-12l-46-28.5a7 7 0 0 0-10.6 6z" />,
  pause: <><rect x="22" y="16" width="20" height="68" rx="10" /><rect x="58" y="16" width="20" height="68" rx="10" /></>,
  home: <path d="M45 13.5a8 8 0 0 1 10 0l28 22a8 8 0 0 1 3 6.300V78a9 9 0 0 1-9 9H63V65a7 7 0 0 0-7-7H44a7 7 0 0 0-7 7v22H23a9 9 0 0 1-9-9V41.800a8 8 0 0 1 3-6.300z" />,
  star: <path d="M45 13.500a5.600 5.600 0 0 1 10 0l9.200 18.900 20.800 3a5.600 5.600 0 0 1 3.100 9.500L73 59.600l3.600 20.700a5.600 5.600 0 0 1-8.100 5.900L50 76.400l-18.500 9.800a5.600 5.600 0 0 1-8.100-5.900L27 59.600 11.900 44.900a5.600 5.600 0 0 1 3.100-9.500l20.800-3z" stroke="currentColor" stroke-width="7" stroke-linejoin="round" />,
  hand: <><rect x="24" y="44" width="54" height="46" rx="23" /><path d="M30 60V31M43.500 54V17M57 54V14M70.500 58V24M30 72 15 55" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" /></>,
  send: <path d="M12.500 45.500 81 12.500a5 5 0 0 1 6.600 6.500L63 87a5 5 0 0 1-9.300.300L43.500 62 66 35 38.500 56.500 12.700 54.500a5 5 0 0 1-.2-9z" stroke="currentColor" stroke-width="5" stroke-linejoin="round" />,
  check: <path d="m22 53 19 19 38-42" fill="none" stroke="currentColor" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />,
  back: <path d="M58 20 28 50l30 30M30 50h48" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />,
  quiet: <><path d="M12 40v20a5 5 0 0 0 5 5h13l19 16a4 4 0 0 0 6.500-3V22a4 4 0 0 0-6.500-3L30 35H17a5 5 0 0 0-5 5z" /><path d="M68 39l22 22M90 39 68 61" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" /></>,
  loud: <><path d="M12 40v20a5 5 0 0 0 5 5h13l19 16a4 4 0 0 0 6.500-3V22a4 4 0 0 0-6.500-3L30 35H17a5 5 0 0 0-5 5z" /><path d="M68 36q10 14 0 28M80 24q20 26 0 52" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" /></>,
  /** More of them behind it. */
  stack: <><rect x="12" y="40" width="76" height="48" rx="12" /><path d="M24 28h52M34 13h32" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" /></>,
  find: <><circle cx="42" cy="42" r="27" fill="none" stroke="currentColor" stroke-width="11" /><path d="m63 63 23 23" stroke="currentColor" stroke-width="13" stroke-linecap="round" /></>,
  cross: <path d="m22 22 56 56M78 22 22 78" stroke="currentColor" stroke-width="14" stroke-linecap="round" />,
  puzzle: <path d="M14 34h20c-6-16 5-24 14-24s20 8 14 24h24v22c14-6 14 28 0 22v14H62c5-14-3-20-13-20s-18 6-13 20H14V72c14 6 18-4 18-11s-6-14-18-9z" stroke="currentColor" stroke-width="5" stroke-linejoin="round" />,
  lock: <><rect x="18" y="42" width="64" height="46" rx="12" /><path d="M32 44V32a18 18 0 0 1 36 0v12" fill="none" stroke="currentColor" stroke-width="10" /></>,
}
export const Pic = ({ name, size }: { name: keyof typeof PICS; size: number }) => <svg width={size} height={size} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">{PICS[name]}</svg>
