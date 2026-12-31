// Finishing strike choreography. Degrees at full extension, relative to
// the attacker's facing. Signed values control the direction of rotation.
// [label, hip turn, shoulder roll, torso pitch, rear arm reach, guard lift, accent]
const rows = {
  doraemon:    ['Pocket Pop',       -11,  9,-10, 14,  8,'#84dcec'],
  goku:        ['Sky Rush',          24,-12,  9, 22, 12,'#ffbf70'],
  thanos:      ['Titan Drop',       -27, 15, 16,-20,  6,'#c8a6ef'],
  'spider-man':['Web Vault',        -33,-22, 12, 12,-26,'#f48581'],
  saitama:     ['Straight Finish',    7, -2,  8, 28,-18,'#f7da77'],
  superman:    ['Skyline',           17,  5, -9, 25,-12,'#8ebffd'],
  naruto:      ['Spiral Drive',      32,-15, 15,  9, 18,'#ffc26b'],
  'iron-man':  ['Jet Burst',        -15,  3, -6, 24, -8,'#ffe49e'],
  gojo:        ['Still Point',      -10, -7, -5, 16,-23,'#c3b4fc'],
  thor:        ['Thunder Drop',      26, 16, 18,-26, 10,'#acdbff'],
  batman:      ['Night Sweep',      -24,-14, 13,-11, 23,'#e4c985'],
  'ben-10':    ['Dial Strike',       18, 11,  6, 13, 21,'#b3e887'],
  deadpool:    ['Double Take',      -31, 17, -4, 12, 26,'#ff998e'],
  luffy:       ['Slingshot',         35, -9, 17, 30,-22,'#ffd19d'],
  kratos:      ['Falling Axe',      -29, 14, 19,-22, 17,'#ff9e78'],
  shinchan:    ['Side Shuffle',     -19, 23,-15,-12,-20,'#ffe88f'],
  homelander:  ['High Command',      -9,  6, -8, 18,-16,'#f6b6aa'],
  sasuke:      ['Flash Step',        28,-19, 14, 23,  4,'#bcbdff']
};
export const finishers=Object.fromEntries(Object.entries(rows).map(([id,[name,hip,roll,pitch,reach,guard,color]])=>
  [id,{name,hip,roll,pitch,reach,guard,color}]));
