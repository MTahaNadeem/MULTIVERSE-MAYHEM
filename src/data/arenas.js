// Arena layouts. Cover boxes are axis-aligned (x/z centre, w/d full size, h height) and destructible.
// Puddles make fighters wet (electric attacks do double). Green Valley is the main arena;
// the rooftop is the older neon map, kept for now. The rest are listed so the menu can show
// what is planned.
const rock=(x,z,w)=>({kind:'rock',x,z,w,d:w*.85,h:w*.8,hp:Math.round(95*w)});
const pine=(x,z,h)=>({kind:'tree',x,z,w:.84,d:.84,h,hp:145});
export const ARENAS = [
  {
    id: 'valley', name: 'Green Valley', radius: 19, ready: true, renderer: 'valley',
    description: 'A sunny meadow between cliffs, a waterfall and a winding river.',
    spawns: [{ x: -4.5, z: 1 }, { x: 4.5, z: -1 }],
    // boulders and trees: they shake when hit, break or topple when destroyed
    covers: [
      { kind: 'rock', x: -9.5, z: 6.5, w: 2.2, d: 1.9, h: 1.6, hp: 215 },
      { kind: 'rock', x: 10.5, z: -6, w: 2.6, d: 2.2, h: 2.0, hp: 255 },
      { kind: 'rock', x: 2.5, z: 11.5, w: 1.6, d: 1.5, h: 1.2, hp: 155 },
      { kind: 'rock', x: -6, z: -11, w: 1.8, d: 1.7, h: 1.4, hp: 185 },
      { kind: 'tree', x: -13, z: -3, w: 0.9, d: 0.9, h: 6.5, hp: 175 },
      { kind: 'tree', x: 13.5, z: 6, w: 0.9, d: 0.9, h: 7, hp: 175 },
      { kind: 'tree', x: 6, z: -13.5, w: 0.9, d: 0.9, h: 6, hp: 175 },
      { kind: 'tree', x: -4, z: 14, w: 0.9, d: 0.9, h: 6.5, hp: 175 },
    ],
    puddles: [],
  },
  {
    id:'grass',name:'Open Meadow',description:'Flat grass to the horizon. No cover or obstacles.',ready:true,radius:19,covers:[],puddles:[],spawns:[{x:-4.5,z:0},{x:4.5,z:0}]
  },
  { id:'mesa',name:'Red Canyon',description:'A windswept sand basin surrounded by red sandstone towers.',ready:true,radius:19,covers:[rock(-11,3,2.4),rock(11,-3,2.4),rock(-4,-10,1.9),rock(4,10,1.9),rock(-8,12,2),rock(8,-12,2)],puddles:[],spawns:[{x:-5,z:0},{x:5,z:0}] },
  { id:'summit',name:'Frost Peak',description:'Snow falls over a high clearing ringed by pines and alpine peaks.',ready:true,radius:19,covers:[pine(-11,-4,5),pine(11,4,5),pine(-5,12,6),pine(5,-12,6),rock(-3,-10,2),rock(3,10,2),rock(-12,6,2.3),rock(12,-6,2.3)],puddles:[],spawns:[{x:-5,z:0},{x:5,z:0}] },
  {
    id:'volcano', name:'Ember Caldera', ready:true, radius:19,
    description:'Vents launch grounded fighters. Jump or dodge as the amber circle closes.',
    station:{kind:'vent',period:5,radius:3.1,sites:[[0,0],[8,-4],[-8,4],[0,-9],[0,9]]},
    covers:[rock(-10,-6,2.3),rock(10,6,2.3),rock(6,-12,1.8),rock(-6,12,1.8),rock(-13,1,2),rock(13,-1,2)],
    puddles:[],spawns:[{x:-5,z:0},{x:5,z:0}]
  },
  {
    id:'shrine', name:'Tide Shrine', ready:true, radius:19,
    description:'Blue surges push fighters away, extinguish fire and leave them wet for four seconds.',
    station:{kind:'tide',period:6,radius:4,sites:[[0,-5],[0,5],[-9,0],[9,0]]},
    covers:[rock(-7,-8,2.1),rock(7,8,2.1),rock(-7,8,1.7),rock(7,-8,1.7),rock(0,13,2),rock(0,-13,2)],
    puddles:[],spawns:[{x:-4,z:0},{x:4,z:0}]
  },
  {
    id:'court', name:'Sun Court', ready:true, radius:19,
    description:'Hold the gold seal uncontested for 1.25 seconds to restore 30 energy and 25 stamina.',
    station:{kind:'sun',period:9,radius:2.8,sites:[[0,0],[-8,-6],[8,6],[8,-6],[-8,6]]},
    covers:[rock(-12,0,2.2),rock(12,0,2.2),rock(-3,-11,1.9),rock(3,11,1.9)],
    puddles:[],spawns:[{x:-5,z:0},{x:5,z:0}]
  },
  {
    id: 'rooftop', name: 'Neon Rooftop (retired)', radius: 13, rain: true, ready: false,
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

  { id: 'station', name: 'Space Station', ready: false },
  { id: 'stadium', name: 'Abandoned Stadium', ready: false },
  { id: 'lab', name: 'Underground Laboratory', ready: false },
  { id: 'islands', name: 'Floating Islands', ready: false },
  { id: 'temple', name: 'Ancient Temple', ready: false },
  { id: 'street', name: 'Rainy Urban Street', ready: false },
];
