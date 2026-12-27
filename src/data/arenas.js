// Arena layouts. Cover boxes are axis-aligned (x/z centre, w/d full size, h height) and destructible.
// Puddles make fighters wet (electric attacks do double). Only the rooftop is built so far;
// the rest are listed so the menu can show what is planned.
export const ARENAS = [
  {
    id: 'rooftop', name: 'Neon Rooftop', radius: 13, rain: true, ready: true,
    description: 'Rain-soaked helipad above a city that never sleeps.',
    spawns: [{ x: -6, z: 0 }, { x: 6, z: 0 }],
    covers: [
      { kind: 'crate', x: -4.5, z: 4.2, w: 1.4, d: 1.4, h: 1.4, hp: 170 },
      { kind: 'crate', x: -5.9, z: 4.6, w: 1.1, d: 1.1, h: 1.1, hp: 140 },
      { kind: 'acunit', x: 5.2, z: -4.4, w: 2.4, d: 1.7, h: 1.5, hp: 280 },
      { kind: 'pillar', x: -2.8, z: -6.4, w: 1.1, d: 1.1, h: 3.4, hp: 420 },
      { kind: 'barrier', x: 7.6, z: 4.8, w: 2.8, d: 0.6, h: 1.1, hp: 220 },
      { kind: 'crate', x: 2.2, z: 7.4, w: 1.3, d: 1.3, h: 1.3, hp: 160 },
      { kind: 'barrier', x: -8.6, z: -3.2, w: 0.6, d: 2.8, h: 1.1, hp: 220 },
      { kind: 'crate', x: 9.2, z: -1.2, w: 1.2, d: 1.2, h: 1.2, hp: 150 },
    ],
    puddles: [{ x: -1.5, z: 2.5, r: 1.7 }, { x: 3.5, z: -6.8, r: 1.3 }, { x: -7.5, z: 6.5, r: 1.4 }, { x: 0.5, z: -2.2, r: 1.0 }],
  },
  { id: 'metropolis', name: 'Destroyed Metropolis', ready: false },
  { id: 'desert', name: 'Desert Arena', ready: false },
  { id: 'snow', name: 'Snow Mountains', ready: false },
  { id: 'volcano', name: 'Volcanic Battlefield', ready: false },
  { id: 'station', name: 'Space Station', ready: false },
  { id: 'stadium', name: 'Abandoned Stadium', ready: false },
  { id: 'lab', name: 'Underground Laboratory', ready: false },
  { id: 'islands', name: 'Floating Islands', ready: false },
  { id: 'temple', name: 'Ancient Temple', ready: false },
  { id: 'street', name: 'Rainy Urban Street', ready: false },
];
