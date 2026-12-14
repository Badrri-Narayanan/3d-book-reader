import type { EnvironmentDef, Palette, TimeOfDay } from './types';

/** Time-of-day base palettes; each environment tints or overrides them. */
const BASE: Record<TimeOfDay, Palette> = {
  day: {
    skyTop: '#5d8fd0', skyHorizon: '#cfe1f2', skyBottom: '#9aa9b5', sun: { dir: [-0.4, 0.75, -0.5], color: '#fff6e2', size: 0.04 }, stars: 0, clouds: 0.45,
    key: { color: '#fff3df', intensity: 2.6, dir: [-2.5, 4.5, 2] }, fill: { sky: '#dbe9ff', ground: '#8a7a64', intensity: 0.9 }, ambient: 0.25, fog: null, exposure: 1, practical: 0,
  },
  sunset: {
    skyTop: '#3a3f7a', skyHorizon: '#ff9b62', skyBottom: '#6d4a55', sun: { dir: [0.6, 0.12, -0.8], color: '#ffb36b', size: 0.06 }, stars: 0.1, clouds: 0.5,
    key: { color: '#ffb47a', intensity: 2.3, dir: [3, 1.6, -2] }, fill: { sky: '#ffc9a0', ground: '#4a3040', intensity: 0.7 }, ambient: 0.2, fog: null, exposure: 1, practical: 0.4,
  },
  evening: {
    skyTop: '#141b3a', skyHorizon: '#5a4a78', skyBottom: '#241c2e', sun: null, stars: 0.5, clouds: 0.3,
    key: { color: '#c9d6ff', intensity: 0.9, dir: [-2, 4, 1] }, fill: { sky: '#6a74b8', ground: '#2a1f2a', intensity: 0.45 }, ambient: 0.18, fog: null, exposure: 1.05, practical: 0.9,
  },
  night: {
    skyTop: '#03050d', skyHorizon: '#141b33', skyBottom: '#06070c', sun: { dir: [-0.5, 0.55, -0.6], color: '#dfe7ff', size: 0.025 }, stars: 1, clouds: 0.1,
    key: { color: '#aebfff', intensity: 0.55, dir: [-2, 4, -1] }, fill: { sky: '#33406e', ground: '#120f16', intensity: 0.35 }, ambient: 0.12, fog: null, exposure: 1.1, practical: 1,
  },
};

const pal = (t: TimeOfDay, o: Partial<Palette> = {}): Palette => ({ ...BASE[t], ...o });
const indoor = (t: TimeOfDay, o: Partial<Palette> = {}): Palette =>
  pal(t, {
    sun: null,
    stars: 0,
    clouds: 0,
    skyTop: '#1b1512',
    skyHorizon: '#2a201a',
    skyBottom: '#120d0a',
    key: { color: '#ffd6a0', intensity: t === 'day' ? 1.9 : 1.3, dir: [-2.2, 4.2, 1.8] },
    fill: { sky: '#ffe3c4', ground: '#3a2618', intensity: t === 'day' ? 0.75 : 0.55 },
    ambient: 0.2,
    practical: t === 'day' ? 0.5 : 1,
    fog: ['#1b1410', 16, 44],
    ...o,
  });

const ALL: TimeOfDay[] = ['day', 'sunset', 'evening', 'night'];

export const ENVIRONMENTS: EnvironmentDef[] = [
  // ---------------------------------------------------------------- Classic (original looks)
  { id: 'desk', name: 'Walnut Desk', category: 'Classic', blurb: 'The original warm reading desk.', times: ['day'], defaultTime: 'day', palette: (t) => indoor(t), ground: 'wood', surface: 'none', props: [], particles: () => [], sounds: [{ id: 'room', volume: 0.6 }, { id: 'clock', volume: 0.4 }], animated: false, preview: 'linear-gradient(160deg,#5a3a24,#2a1a10 60%,#140d08)', legacy: 'desk' },
  { id: 'studio', name: 'Gradient Studio', category: 'Classic', blurb: 'The stylized pastel studio.', times: ['day'], defaultTime: 'day', palette: (t) => pal(t), ground: 'tile', surface: 'none', props: [], particles: () => [], sounds: [{ id: 'music-pad', volume: 0.5 }], animated: false, preview: 'radial-gradient(120% 90% at 20% 10%,#fff5ec,#f3e9ff 45%,#dfe8ff)', legacy: 'studio' },
  { id: 'clean', name: 'Clean', category: 'Classic', blurb: 'Nothing but the book.', times: ['day'], defaultTime: 'day', palette: (t) => pal(t), ground: 'tile', surface: 'none', props: [], particles: () => [], sounds: [{ id: 'room', volume: 0.5 }], animated: false, preview: 'radial-gradient(120% 100% at 50% 0%,#3a2c22,#1a1410 55%,#0e0b09)', legacy: 'clean' },

  // ---------------------------------------------------------------- Nature & Outdoors
  {
    id: 'beach', name: 'Beach', category: 'Nature & Outdoors', blurb: 'Waves, sea breeze and gulls at golden hour.', times: ALL, defaultTime: 'sunset',
    palette: (t) => pal(t, { fog: [t === 'night' ? '#0b1022' : t === 'sunset' ? '#e9a67e' : '#cfe1f2', 14, 46] }),
    ground: 'sand', surface: 'blanket', props: ['ocean'], particles: () => [],
    sounds: [{ id: 'ocean', volume: 0.8 }, { id: 'breeze', volume: 0.5 }, { id: 'seagulls', volume: 0.5 }], animated: true,
    preview: 'linear-gradient(180deg,#3a3f7a 0%,#ff9b62 45%,#3b6f9a 55%,#e8cf9e 75%)',
  },
  {
    id: 'rainy-window', name: 'Rainy Window', category: 'Nature & Outdoors', blurb: 'Rain streaks the glass; thunder rolls far away.', times: ['day', 'evening', 'night'], defaultTime: 'evening',
    palette: (t) => indoor(t, { key: { color: '#b9c8e6', intensity: t === 'day' ? 1.4 : 0.7, dir: [0, 3.5, -3] }, fill: { sky: '#8ea2c8', ground: '#2a2420', intensity: 0.5 }, practical: t === 'day' ? 0.3 : 0.9 }),
    ground: 'wood', groundColor: '#8f7a68', surface: 'oak', props: ['room', 'window-rain', 'lamp', 'mug', 'plants'], particles: () => [],
    sounds: [{ id: 'rain-window', volume: 0.8 }, { id: 'thunder', volume: 0.4 }, { id: 'room', volume: 0.3 }], animated: true,
    preview: 'linear-gradient(180deg,#2c3a55,#4f5d78 50%,#3a2a20 51%,#1f160f)',
  },
  {
    id: 'forest', name: 'Forest', category: 'Nature & Outdoors', blurb: 'Birdsong, rustling leaves and light through trees.', times: ALL, defaultTime: 'day',
    palette: (t) => pal(t, { skyHorizon: t === 'day' ? '#cfe6c9' : BASE[t].skyHorizon, fill: { sky: '#cfe8c0', ground: '#2f3a20', intensity: 0.7 }, fog: [t === 'night' ? '#05070a' : t === 'day' ? '#a9c4a0' : '#5b4a4a', 6, 30] }),
    ground: 'moss', surface: 'blanket', props: ['forest'], particles: (t) => (t === 'night' || t === 'evening' ? ['fireflies'] : ['dust', 'leaves']),
    sounds: [{ id: 'birds', volume: 0.7 }, { id: 'leaves', volume: 0.5 }, { id: 'breeze', volume: 0.4 }], animated: true,
    preview: 'linear-gradient(180deg,#a9cfa0,#3f6b3a 45%,#1d3318 80%)',
  },
  {
    id: 'mountain-cabin', name: 'Mountain Cabin', category: 'Nature & Outdoors', blurb: 'Fire crackling inside, snow falling outside.', times: ['day', 'evening', 'night'], defaultTime: 'evening',
    palette: (t) => indoor(t, { practical: 1.1, key: { color: '#ffc488', intensity: 1.1, dir: [-3, 2.5, 1] } }),
    ground: 'wood', groundColor: '#a07850', surface: 'walnut', props: ['cabin', 'window-snow', 'fireplace', 'mug'], particles: () => ['embers'],
    sounds: [{ id: 'fire', volume: 0.75 }, { id: 'cold-wind', volume: 0.35 }, { id: 'clock', volume: 0.25 }], animated: true,
    preview: 'linear-gradient(180deg,#25334d,#7f93b8 40%,#5a3520 41%,#c56a2a 85%)',
  },
  {
    id: 'lakeside', name: 'Lakeside', category: 'Nature & Outdoors', blurb: 'Still water, birds and a gentle lapping shore.', times: ALL, defaultTime: 'sunset',
    palette: (t) => pal(t, { fog: [t === 'night' ? '#070a14' : t === 'sunset' ? '#c9918a' : '#bcd4e6', 12, 45] }),
    ground: 'grass', surface: 'blanket', props: ['lake', 'mountains'], particles: (t) => (t === 'night' ? ['fireflies'] : []),
    sounds: [{ id: 'lake', volume: 0.7 }, { id: 'birds', volume: 0.4 }, { id: 'breeze', volume: 0.35 }], animated: true,
    preview: 'linear-gradient(180deg,#46508a,#e7a17a 40%,#6f86a8 52%,#4d6a3a 80%)',
  },
  {
    id: 'night-sky', name: 'Night Sky', category: 'Nature & Outdoors', blurb: 'Crickets under a sky full of stars.', times: ['night'], defaultTime: 'night',
    palette: (t) => pal(t, { stars: 1, clouds: 0, fog: ['#04060c', 14, 50], key: { color: '#9fb4ff', intensity: 0.6, dir: [-2, 4, -1] } }),
    ground: 'grass', groundColor: '#3a4a3a', surface: 'blanket', props: ['mountains', 'candles'], particles: () => ['fireflies'],
    sounds: [{ id: 'crickets', volume: 0.6 }, { id: 'night', volume: 0.6 }], animated: true,
    preview: 'radial-gradient(circle at 70% 20%,#fff 0 1px,transparent 2px),radial-gradient(circle at 30% 35%,#fff 0 1px,transparent 2px),linear-gradient(180deg,#03050d,#141b33 70%,#0d140e)',
  },

  {
    id: 'tropical-island', name: 'Tropical Island', category: 'Nature & Outdoors', blurb: 'Palm shade, a turquoise lagoon and gentle surf.', times: ALL, defaultTime: 'day',
    palette: (t) => pal(t, { skyHorizon: t === 'day' ? '#d6f0f4' : BASE[t].skyHorizon, fill: { sky: t === 'day' ? '#e6fbff' : BASE[t].fill.sky, ground: '#9a8a62', intensity: 0.85 }, fog: [t === 'night' ? '#081224' : t === 'sunset' ? '#f0a880' : t === 'evening' ? '#3a3a62' : '#cdeef2', 22, 70] }),
    ground: 'sand', groundColor: '#fff4dc', surface: 'blanket', props: ['lagoon', 'palms'], particles: (t) => (t === 'night' ? ['fireflies'] : []),
    sounds: [{ id: 'ocean', volume: 0.6 }, { id: 'breeze', volume: 0.45 }, { id: 'birds', volume: 0.3 }, { id: 'seagulls', volume: 0.2 }], animated: true,
    preview: 'radial-gradient(40% 30% at 18% 40%,#2f7a3a 0 40%,transparent 41%),linear-gradient(180deg,#7cc6ea 0%,#d6f0f4 42%,#2fc4c0 44%,#1a8aa0 62%,#f3dfb0 64%)',
  },

  // ---------------------------------------------------------------- Indoor & Cozy
  {
    id: 'reading-room', name: 'Reading Room', category: 'Indoor & Cozy', blurb: 'A warm lamp, a soft rug and a quiet room.', times: ['day', 'evening', 'night'], defaultTime: 'evening',
    palette: (t) => indoor(t), ground: 'carpet', groundColor: '#6b3b2c', surface: 'walnut', props: ['room', 'lamp', 'plants', 'clock', 'shelves-traditional'], particles: () => ['dust'],
    sounds: [{ id: 'room', volume: 0.6 }, { id: 'clock', volume: 0.35 }], animated: false,
    preview: 'radial-gradient(60% 50% at 30% 30%,#ffcf8a55,transparent),linear-gradient(180deg,#3b2a20,#6b3b2c 70%,#2a1810)',
  },
  {
    id: 'library', name: 'Traditional Library', category: 'Indoor & Cozy', blurb: 'Tall shelves, old wood and the odd page turning.', times: ['day', 'evening'], defaultTime: 'day',
    palette: (t) => indoor(t, { fog: ['#20150e', 15, 42] }), ground: 'wood', groundColor: '#6f4a30', surface: 'walnut', props: ['room', 'shelves-traditional', 'lamp', 'clock'], particles: () => ['dust'],
    sounds: [{ id: 'library', volume: 0.7 }, { id: 'pages', volume: 0.5 }, { id: 'clock', volume: 0.3 }], animated: false,
    preview: 'repeating-linear-gradient(90deg,#5a2a1e 0 8px,#2e4a3a 8px 14px,#7a5a2a 14px 22px,#3a2018 22px 26px),linear-gradient(#2a1a10,#2a1a10)',
  },
  {
    id: 'modern-library', name: 'Modern Library', category: 'Indoor & Cozy', blurb: 'Pale oak, white shelves and soft daylight.', times: ['day', 'evening'], defaultTime: 'day',
    palette: (t) => indoor(t, { skyTop: '#d9dde2', skyHorizon: '#eef0f2', skyBottom: '#c9ccd0', key: { color: '#ffffff', intensity: t === 'day' ? 2.2 : 1.4, dir: [-1.5, 5, 2] }, fill: { sky: '#ffffff', ground: '#b9b2a8', intensity: 0.9 }, fog: ['#e4e6e8', 18, 48], practical: 0.4 }),
    ground: 'tile', groundColor: '#cfcac2', surface: 'white', wall: '#ece8e1', props: ['room', 'shelves-modern', 'plants'], particles: () => [],
    sounds: [{ id: 'library', volume: 0.5 }, { id: 'music-pad', volume: 0.25 }], animated: false,
    preview: 'repeating-linear-gradient(90deg,#f4f2ee 0 18px,#d6cfc4 18px 20px),linear-gradient(#e9e6e1,#e9e6e1)',
  },
  {
    id: 'fireplace', name: 'Cozy Fireplace', category: 'Indoor & Cozy', blurb: 'Orange firelight and a crackling hearth.', times: ['evening', 'night'], defaultTime: 'evening',
    palette: (t) => indoor(t, { key: { color: '#ffb36b', intensity: 0.9, dir: [-3, 2.2, 0.5] }, practical: 1.3, fog: ['#1a0e08', 14, 38] }),
    ground: 'carpet', groundColor: '#7a2f22', surface: 'walnut', props: ['room', 'fireplace', 'candles', 'mug'], particles: () => ['embers'],
    sounds: [{ id: 'fire', volume: 0.85 }, { id: 'clock', volume: 0.2 }], animated: true,
    preview: 'radial-gradient(50% 40% at 25% 70%,#ff8a2a,#a33a10 40%,transparent 70%),linear-gradient(180deg,#2a140c,#1a0a06)',
  },
  {
    id: 'coffee-shop', name: 'Coffee Shop', category: 'Indoor & Cozy', blurb: 'Murmured conversation, cups and an espresso machine.', times: ['day', 'evening'], defaultTime: 'day',
    palette: (t) => indoor(t, { key: { color: '#ffe0b8', intensity: t === 'day' ? 2 : 1.2, dir: [2, 4, 2] }, practical: 0.8 }),
    ground: 'tile', groundColor: '#8a6a52', surface: 'oak', wall: '#5a3f2e', props: ['room', 'cafe', 'mug', 'plants', 'window-day'], particles: () => ['dust'],
    sounds: [{ id: 'cafe', volume: 0.7 }, { id: 'cups', volume: 0.5 }, { id: 'coffee-machine', volume: 0.45 }], animated: true,
    preview: 'radial-gradient(30% 30% at 70% 25%,#ffd08a88,transparent),linear-gradient(180deg,#4a3324,#8a6a52 70%,#2a1a10)',
  },
  {
    id: 'rainy-cafe', name: 'Rainy Café', category: 'Indoor & Cozy', blurb: 'A warm café while rain falls outside.', times: ['day', 'evening', 'night'], defaultTime: 'evening',
    palette: (t) => indoor(t, { key: { color: '#c3d0ea', intensity: 0.9, dir: [0, 3.5, -3] }, practical: 1 }),
    ground: 'tile', groundColor: '#6e5644', surface: 'oak', wall: '#5a3f2e', props: ['room', 'cafe', 'window-rain', 'mug'], particles: () => [],
    sounds: [{ id: 'rain-window', volume: 0.7 }, { id: 'cafe', volume: 0.45 }, { id: 'cups', volume: 0.35 }], animated: true,
    preview: 'linear-gradient(180deg,#34405a,#56657e 45%,#5a3c28 46%,#2a1a10)',
  },

  {
    id: 'office', name: 'City Office', category: 'Indoor & Cozy', blurb: 'A desk by a skyline window, after everyone has gone home.', times: ALL, defaultTime: 'evening',
    palette: (t) => indoor(t, { skyTop: '#1c2026', skyHorizon: '#2a2f36', skyBottom: '#121417', key: { color: t === 'day' ? '#f4f8ff' : '#dfe6f2', intensity: t === 'day' ? 2 : 1.1, dir: [1, 4, -3] }, fill: { sky: '#e6eefa', ground: '#3a3e44', intensity: t === 'day' ? 0.8 : 0.5 }, fog: ['#1a1d22', 16, 44], practical: t === 'day' ? 0.4 : 1 }),
    ground: 'carpet', groundColor: '#5a626c', surface: 'white', wall: '#c9ccd0', props: ['room', 'office', 'mug', 'plants'], particles: () => [],
    sounds: [{ id: 'room', volume: 0.55 }, { id: 'cafe', volume: 0.15 }, { id: 'clock', volume: 0.25 }], animated: false,
    preview: 'repeating-linear-gradient(90deg,transparent 0 22px,#3a404a 22px 25px),linear-gradient(180deg,#141b3a 0%,#2b3150 40%,#0c0f18 41%,#0c0f18 58%,#5a626c 59%)',
  },

  // ---------------------------------------------------------------- Fantasy & Creative
  {
    id: 'magical-library', name: 'Magical Library', category: 'Fantasy & Creative', blurb: 'Glowing tomes and drifting motes of light.', times: ['evening', 'night'], defaultTime: 'night',
    palette: (t) => indoor(t, { skyTop: '#140b26', skyHorizon: '#2b1a4a', skyBottom: '#0b0614', key: { color: '#c9a8ff', intensity: 0.9, dir: [-2, 4, 1] }, fill: { sky: '#8a6cff', ground: '#1a1030', intensity: 0.6 }, fog: ['#140b26', 14, 40], practical: 1.2 }),
    ground: 'marble', groundColor: '#2a2040', surface: 'walnut', props: ['room', 'shelves-magic', 'candles'], particles: () => ['magic'],
    sounds: [{ id: 'magic', volume: 0.6 }, { id: 'library', volume: 0.4 }, { id: 'chimes', volume: 0.3 }], animated: true,
    preview: 'radial-gradient(circle at 60% 30%,#c9a8ff 0 2px,transparent 3px),radial-gradient(circle at 30% 60%,#ffd27a 0 2px,transparent 3px),linear-gradient(180deg,#2b1a4a,#140b26)',
  },
  {
    id: 'arcane-study', name: 'Arcane Study', category: 'Fantasy & Creative', blurb: 'Gothic arches, candlelight and a quiet hearth — an original old-castle study.', times: ['evening', 'night'], defaultTime: 'night',
    palette: (t) => indoor(t, { skyTop: '#0f0d14', skyHorizon: '#231b24', skyBottom: '#0a0809', key: { color: '#ffcf8a', intensity: 0.8, dir: [-2, 3, 1] }, practical: 1.3, fog: ['#0f0c0c', 14, 38] }),
    ground: 'stone', surface: 'walnut', props: ['gothic', 'candles', 'fireplace', 'shelves-traditional'], particles: () => ['dust', 'embers'],
    sounds: [{ id: 'fire', volume: 0.6 }, { id: 'library', volume: 0.4 }, { id: 'cold-wind', volume: 0.25 }], animated: true,
    preview: 'radial-gradient(40% 40% at 50% 70%,#ffb85a66,transparent),linear-gradient(180deg,#231b24,#0f0d14)',
  },
  {
    id: 'space-station', name: 'Space Station', category: 'Fantasy & Creative', blurb: 'Starlight through the viewport and a low station hum.', times: ['night'], defaultTime: 'night',
    palette: (t) => pal(t, { skyTop: '#000003', skyHorizon: '#050816', skyBottom: '#000002', stars: 1, sun: { dir: [0.7, 0.3, -0.6], color: '#ffffff', size: 0.02 }, key: { color: '#cfe0ff', intensity: 1.4, dir: [3, 3, -2] }, fill: { sky: '#3ac3ff', ground: '#101828', intensity: 0.5 }, practical: 0.8 }),
    ground: 'metal', surface: 'metal', props: ['station'], particles: () => [],
    sounds: [{ id: 'space', volume: 0.75 }, { id: 'music-pad', volume: 0.25 }], animated: true,
    preview: 'radial-gradient(30% 30% at 70% 40%,#3a6ad0,#10204a 60%,transparent 61%),radial-gradient(circle at 20% 20%,#fff 0 1px,transparent 2px),linear-gradient(#000,#050816)',
  },
  {
    id: 'zen-garden', name: 'Japanese Zen Garden', category: 'Fantasy & Creative', blurb: 'Raked sand, bamboo and a trickling fountain.', times: ['day', 'sunset', 'evening'], defaultTime: 'day',
    palette: (t) => pal(t, { fill: { sky: '#e8f0e0', ground: '#7a7060', intensity: 0.8 }, fog: [t === 'day' ? '#dfe6dc' : t === 'sunset' ? '#e3b398' : '#2a2438', 10, 34] }),
    ground: 'zen', surface: 'slab', props: ['zen'], particles: (t) => (t === 'day' ? ['petals'] : ['fireflies']),
    sounds: [{ id: 'fountain', volume: 0.55 }, { id: 'bamboo', volume: 0.4 }, { id: 'breeze', volume: 0.35 }, { id: 'chimes', volume: 0.2 }], animated: true,
    preview: 'repeating-radial-gradient(circle at 70% 60%,#e9e2d0 0 4px,#d8cfb8 4px 7px),linear-gradient(#e9e2d0,#e9e2d0)',
  },
  {
    id: 'nuclear-bunker', name: 'Nuclear Bunker', category: 'Fantasy & Creative', blurb: 'Concrete walls, a humming vent and one flickering bulb, deep underground.', times: ['night'], defaultTime: 'night',
    palette: (t) => indoor(t, { skyTop: '#0b0c0a', skyHorizon: '#161713', skyBottom: '#080907', key: { color: '#ffe2a0', intensity: 0.7, dir: [0, 5, 0.5] }, fill: { sky: '#c9c08a', ground: '#1a1a16', intensity: 0.55 }, ambient: 0.22, fog: ['#0c0d0a', 12, 34], practical: 1.1 }),
    ground: 'metal', groundColor: '#6a6e66', surface: 'metal', props: ['bunker'], particles: () => ['dust'],
    sounds: [{ id: 'space', volume: 0.5 }, { id: 'wind', volume: 0.15 }, { id: 'clock', volume: 0.2 }], animated: true,
    preview: 'radial-gradient(22% 30% at 30% 55%,#5a5e58 0 60%,#2a2c28 61% 75%,transparent 76%),repeating-linear-gradient(135deg,#e8b818 0 8px,#141410 8px 16px) 0 88%/100% 10px no-repeat,linear-gradient(180deg,#3a3a34,#1a1a16)',
  },
];

export const ENV_BY_ID: Record<string, EnvironmentDef> = Object.fromEntries(ENVIRONMENTS.map((e) => [e.id, e]));
export const envOrDefault = (id: string | undefined): EnvironmentDef => ENV_BY_ID[id ?? ''] ?? ENV_BY_ID.desk;
export const CATEGORIES = ['Classic', 'Nature & Outdoors', 'Indoor & Cozy', 'Fantasy & Creative'] as const;
