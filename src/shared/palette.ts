import type { ThreadColorKey } from './types.js';

export interface PaletteEntry {
  key: ThreadColorKey;
  label: string;
  accent: string;
  anchorBg: string;
  anchorBorder: string;
  diffAddBg: string;
  diffDelBg: string;
  badgeBg: string;
  badgeText: string;
}

// Google Material 3 harmonic annotation palette (calibrated for both Light & Dark surfaces)
export const PALETTE: Record<ThreadColorKey, PaletteEntry> = {
  amber: {
    key: 'amber',
    label: '琥珀金',
    accent: '#f9ab00',
    anchorBg: 'rgba(249, 171, 0, 0.16)',
    anchorBorder: 'rgba(249, 171, 0, 0.68)',
    diffAddBg: 'rgba(249, 171, 0, 0.26)',
    diffDelBg: 'rgba(249, 171, 0, 0.11)',
    badgeBg: 'rgba(249, 171, 0, 0.16)',
    badgeText: '#e37400',
  },
  sky: {
    key: 'sky',
    label: '谷歌蓝',
    accent: '#1a73e8',
    anchorBg: 'rgba(26, 115, 232, 0.16)',
    anchorBorder: 'rgba(66, 133, 244, 0.72)',
    diffAddBg: 'rgba(26, 115, 232, 0.26)',
    diffDelBg: 'rgba(26, 115, 232, 0.11)',
    badgeBg: 'rgba(26, 115, 232, 0.16)',
    badgeText: '#4285f4',
  },
  mint: {
    key: 'mint',
    label: '翡翠绿',
    accent: '#1e8e3e',
    anchorBg: 'rgba(30, 142, 62, 0.16)',
    anchorBorder: 'rgba(52, 168, 83, 0.72)',
    diffAddBg: 'rgba(30, 142, 62, 0.26)',
    diffDelBg: 'rgba(30, 142, 62, 0.11)',
    badgeBg: 'rgba(30, 142, 62, 0.16)',
    badgeText: '#34a853',
  },
  coral: {
    key: 'coral',
    label: '珊瑚红',
    accent: '#d93025',
    anchorBg: 'rgba(217, 48, 37, 0.16)',
    anchorBorder: 'rgba(234, 67, 53, 0.72)',
    diffAddBg: 'rgba(217, 48, 37, 0.26)',
    diffDelBg: 'rgba(217, 48, 37, 0.11)',
    badgeBg: 'rgba(217, 48, 37, 0.16)',
    badgeText: '#ea4335',
  },
  lavender: {
    key: 'lavender',
    label: '紫水晶',
    accent: '#9334e6',
    anchorBg: 'rgba(147, 52, 230, 0.16)',
    anchorBorder: 'rgba(161, 66, 244, 0.72)',
    diffAddBg: 'rgba(147, 52, 230, 0.26)',
    diffDelBg: 'rgba(147, 52, 230, 0.11)',
    badgeBg: 'rgba(147, 52, 230, 0.16)',
    badgeText: '#a142f4',
  },
  teal: {
    key: 'teal',
    label: '青松绿',
    accent: '#12b5cb',
    anchorBg: 'rgba(18, 181, 203, 0.16)',
    anchorBorder: 'rgba(18, 181, 203, 0.70)',
    diffAddBg: 'rgba(18, 181, 203, 0.26)',
    diffDelBg: 'rgba(18, 181, 203, 0.11)',
    badgeBg: 'rgba(18, 181, 203, 0.16)',
    badgeText: '#12b5cb',
  },
  rose: {
    key: 'rose',
    label: '蔷薇粉',
    accent: '#e52592',
    anchorBg: 'rgba(229, 37, 146, 0.16)',
    anchorBorder: 'rgba(229, 37, 146, 0.70)',
    diffAddBg: 'rgba(229, 37, 146, 0.26)',
    diffDelBg: 'rgba(229, 37, 146, 0.11)',
    badgeBg: 'rgba(229, 37, 146, 0.16)',
    badgeText: '#f439a0',
  },
  indigo: {
    key: 'indigo',
    label: '星际靛',
    accent: '#3f51b5',
    anchorBg: 'rgba(63, 81, 181, 0.18)',
    anchorBorder: 'rgba(121, 134, 203, 0.75)',
    diffAddBg: 'rgba(63, 81, 181, 0.28)',
    diffDelBg: 'rgba(63, 81, 181, 0.12)',
    badgeBg: 'rgba(63, 81, 181, 0.18)',
    badgeText: '#7986cb',
  },
};

export const PALETTE_ORDER: ThreadColorKey[] = [
  'sky',
  'amber',
  'mint',
  'coral',
  'lavender',
  'teal',
  'rose',
  'indigo',
];

export function pickNextColor(usedColors: ThreadColorKey[]): ThreadColorKey {
  const counts = new Map<ThreadColorKey, number>();
  for (const key of PALETTE_ORDER) counts.set(key, 0);
  for (const c of usedColors) {
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let best: ThreadColorKey = PALETTE_ORDER[0];
  let bestCount = Infinity;
  for (const key of PALETTE_ORDER) {
    const count = counts.get(key) ?? 0;
    if (count < bestCount) {
      bestCount = count;
      best = key;
    }
  }
  return best;
}
