import type { SVGProps } from 'react';

/** Minimal stroke icon set (inline SVG — no icon font or library). */
const Base = ({ children, ...p }: SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {children}
  </svg>
);

export const IconBack = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M15 18l-6-6 6-6" /></Base>;
export const IconNext = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M9 18l6-6-6-6" /></Base>;
export const IconPrev = IconBack;
export const IconPlus = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const IconMinus = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M5 12h14" /></Base>;
export const IconSettings = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}>
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </Base>
);
export const IconExpand = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Base>;
export const IconCollapse = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></Base>;
export const IconBookmark = ({ filled, ...p }: SVGProps<SVGSVGElement> & { filled?: boolean }) => (
  <Base {...p}><path d="M6 4h12v17l-6-4-6 4z" fill={filled ? 'currentColor' : 'none'} /></Base>
);
export const IconList = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></Base>;
export const IconPalette = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}>
    <path d="M12 3a9 9 0 100 18c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H16a5 5 0 005-5c0-4-4-7.4-9-7.4z" />
    <circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="14.5" cy="7" r="1" />
  </Base>
);
export const IconMore = (p: SVGProps<SVGSVGElement>) => <Base {...p}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Base>;
export const IconClose = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M6 6l12 12M18 6L6 18" /></Base>;
export const IconUpload = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></Base>;
export const IconSearch = (p: SVGProps<SVGSVGElement>) => <Base {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></Base>;
export const IconTrash = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></Base>;
export const IconEdit = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /></Base>;
export const IconReset = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 12a8 8 0 108-8 8.5 8.5 0 00-6 2.5L4 9" /><path d="M4 4v5h5" /></Base>;
export const IconKeyboard = (p: SVGProps<SVGSVGElement>) => <Base {...p}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></Base>;
export const IconBook = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5z" /><path d="M12 6v13.5" /></Base>
);
export const IconSpeaker = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" /></Base>;
export const IconPause = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M8 5v14M16 5v14" /></Base>;
export const IconPlay = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M7 5l12 7-12 7z" /></Base>;
export const IconStop = (p: SVGProps<SVGSVGElement>) => <Base {...p}><rect x="6" y="6" width="12" height="12" rx="1.5" /></Base>;
export const IconGrid = (p: SVGProps<SVGSVGElement>) => <Base {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" /></Base>;
/** Display settings: a monitor. */
export const IconMonitor = (p: SVGProps<SVGSVGElement>) => <Base {...p}><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M9 20h6M12 16v4" /></Base>;
export const IconCamera = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></Base>;
export const IconLandscape = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M3 19l6-8 4 5 3-3 5 6z" /><circle cx="16.5" cy="7.5" r="2" /></Base>;
export const IconHash = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" /></Base>;
export const IconVolume = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 010 7" /></Base>;
export const IconMute = (p: SVGProps<SVGSVGElement>) => <Base {...p}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 9l5 6M22 9l-5 6" /></Base>;
