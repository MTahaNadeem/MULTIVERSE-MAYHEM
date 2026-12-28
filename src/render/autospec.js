// A model spec for any fighter that has no character folder of its own: built from the free
// base kit (two bodies, two outfits, eight hair pieces) and coloured from the fighter's `look`.
// These are stand-ins so every roster entry can fight in 3D; a fighter gets its own model by
// adding assets/characters/<id>/character.json (see assets/characters/README.md).
import * as THREE from 'three';

const SKIN = {
  m: { light: 'textures/characters/T_Superhero_Male_Ligh_2048.jpg', dark: 'textures/characters/T_Superhero_Male_Dark_2048.jpg' },
  f: { light: 'textures/characters/T_Superhero_Female_Light_BaseColor_2048.jpg', dark: 'textures/characters/T_Superhero_Female_Dark_BaseColor_2048.jpg' },
};
// Built-in fighters whose text does not say; everyone else is read from their description.
const FEMALE = new Set(['kaida', 'frost', 'sunward', 'tangle']);
const MALE = new Set(['brick', 'pockets', 'ronin', 'nova', 'chacha', 'sentinel', 'kiko', 'nightjar', 'zeke', 'vorgath', 'vincent', 'tito']);

export function genderOf(def) {
  if (def.model?.gender) return def.model.gender;
  if (FEMALE.has(def.id)) return 'f';
  if (MALE.has(def.id)) return 'm';
  const txt = [def.description, ...(def.abilities || []).map((a) => a.desc), def.ultimate?.desc].join(' ');
  const she = (txt.match(/\b(she|her|herself)\b/gi) || []).length, he = (txt.match(/\b(he|his|him|himself)\b/gi) || []).length;
  return she > he ? 'f' : 'm';
}

const hsl = (hex) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return o; };

// Very dark cloth is raised a little: pure black shows no folds at all under any light.
const lift = (hex, min) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return o.l >= min ? hex : '#' + c.setHSL(o.h, o.s, min).getHexString(); };

export function autoSpec(def) {
  const look = def.look || {}, g = genderOf(def), G = g === 'f' ? 'female' : 'male';
  const head = look.head || 'short', extra = look.extra || [];
  const ranger = def.personality === 'TACTICAL' || ['hood', 'cowl', 'witch', 'visor', 'helmet'].includes(head) || extra.includes('cape');
  const body = lift(look.body || '#3a5a7a', ranger ? 0.2 : 0.13), hairColor = look.hair || '#2a211c';
  // skin: natural tones keep the painted texture with a light tint; others are dyed
  const sk = hsl(look.skin || '#e0ac69');
  const natural = sk.h > 0.015 && sk.h < 0.15 && sk.s > 0.18;
  const skin = {
    src: `bodies/hero_${g}/body.gltf`,
    skinTexture: SKIN[g][sk.l < 0.5 ? 'dark' : 'light'],
    hide: ranger ? ['chest', 'hips', 'upperarm', 'forearm', 'thigh', 'calf', 'foot'] : ['chest', 'hips', 'upperarm', 'thigh', 'calf', 'foot'],
  };
  if (!natural) { skin.colorize = look.skin; skin.colorizeAmount = 0.6; }
  const parts = [];
  if (ranger) {
    const dye = [{ hue: 0.3, width: 0.12, satMin: 0.25, ref: 0.42, to: body }];
    for (const p of ['body', 'arms', 'legs', 'feet_boots', 'body_belts']) parts.push({ src: `outfits/${G}_ranger_${p}.gltf`, dye });
    if (extra.includes('pads')) parts.push({ src: `outfits/${G}_ranger_${g === 'f' ? 'acc_pauldrons' : 'acc_pauldron'}.gltf`, dye });
    if (['hood', 'cowl'].includes(head)) parts.push({ src: `outfits/${G}_ranger_head_hood.gltf`, dye });
  } else {
    const dye = [{ hue: -1, satMin: 0.6, ref: 0.34, to: body }]; // the light shirt cloth (values in linear colour)
    for (const p of ['body', 'arms', 'legs', 'feet']) parts.push({ src: `outfits/${G}_peasant_${p}.gltf`, dye });
  }
  // hair
  let hair = null;
  const longHair = ['ponytail', 'longhair', 'witch'].includes(head);
  const shortStyled = ['spiky', 'topknot', 'mohawk', 'slick', 'short'].includes(head);
  const bald = ['bald', 'robot'].includes(head);
  if (longHair) hair = 'hair_long';
  else if (shortStyled) hair = g === 'f' ? 'hair_buns' : 'hair_simpleparted';
  else if (!bald) hair = g === 'f' ? 'hair_buzzedfemale' : 'hair_buzzed';
  else if (g === 'f') hair = 'hair_buzzedfemale';
  if (head === 'hood' || head === 'cowl') hair = g === 'f' ? 'hair_buzzedfemale' : 'hair_buzzed';
  if (extra.includes('beard') || extra.includes('moustache') || head === 'viking') parts.push({ src: 'hair/hair_beard.gltf', colorize: hairColor, kind: 'hair' });
  return {
    auto: true,
    body: skin,
    parts,
    hair: hair ? { src: `hair/${hair}.gltf`, color: hairColor } : null,
    eyes: '#ffffff',
    scale: look.height ?? 1,
    bulk: look.bulk ?? 1,
  };
}
