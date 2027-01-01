// Project-wide presentation settings. The title is a working title: change it here and the
// menus, title cards, signs and watermark all follow.
export const GAME = {
  title: 'MULTIVERSE MAYHEM',
  tagline: 'Who Would Win?',
  version: '3.2.0-private',
  watermark: '@your_channel',
};

export const QUALITY = {
  // grass: blade instances; ao: ground-truth ambient occlusion; msaa: samples on the scene target
  lite:   { label: 'Laptop', pixelRatio: 0.6, shadows: 0, softShadows: false, ao: false, bloom: false, msaa: 0, grass: 4000, farProps: 0.12, terrainSeg: 96, particles: 600, ghosts: 0, ribbons: false },
  low:    { label: 'Low',    pixelRatio: 0.75, shadows: 0, softShadows: false, ao: false, bloom: false, msaa: 0, grass: 12000, farProps: 0.22,  terrainSeg: 128, particles: 1500, ghosts: 0, ribbons: false },
  medium: { label: 'Medium', pixelRatio: 1,    shadows: 2048, softShadows: false, ao: false, bloom: false, msaa: 0, grass: 50000, farProps: 0.55,  terrainSeg: 200, particles: 3000, ghosts: 1, ribbons: true },
  high:   { label: 'High',   pixelRatio: 1,    shadows: 2048, softShadows: true,  ao: false, bloom: false, msaa: 0, grass: 80000, farProps: 0.8,  terrainSeg: 256, particles: 5000, ghosts: 2, ribbons: true },
  ultra:  { label: 'Ultra',  pixelRatio: 1.25, shadows: 4096, softShadows: true,  ao: true,  bloom: true,  msaa: 4, grass: 130000, farProps: 1, terrainSeg: 320, particles: 8000, ghosts: 3, ribbons: true },
};
Object.defineProperty(QUALITY, 'cinematic', { value: QUALITY.ultra, enumerable: false }); // older saved settings
