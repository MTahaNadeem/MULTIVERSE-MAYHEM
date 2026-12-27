// Project-wide presentation settings. The title is a working title: change it here and the
// menus, title cards, signs and watermark all follow.
export const GAME = {
  title: 'MULTIVERSE MAYHEM',
  tagline: 'Who Would Win?',
  version: '0.6.0',
  watermark: '@your_channel',
};

export const QUALITY = {
  low:       { label: 'Low',       pixelRatio: 0.75, shadows: 0,    bloom: false, rain: 700,  buildings: 110, particles: 1500, ghosts: 0, ribbons: false },
  medium:    { label: 'Medium',    pixelRatio: 1,    shadows: 1024, bloom: true,  rain: 1800, buildings: 170, particles: 3000, ghosts: 1, ribbons: true },
  high:      { label: 'High',      pixelRatio: 1.5,  shadows: 2048, bloom: true,  rain: 3200, buildings: 230, particles: 5000, ghosts: 2, ribbons: true },
  cinematic: { label: 'Cinematic', pixelRatio: 2,    shadows: 4096, bloom: true,  rain: 5000, buildings: 300, particles: 8000, ghosts: 3, ribbons: true },
};
