// Packaged fighters. Keep in sync with assets/characters.
export const ROSTER_SLOTS = 64;
export const FIGHTERS = [
  {
    "id": "doraemon",
    "name": "Doraemon",
    "style": "Gadget specialist",
    "personality": "TACTICAL",
    "description": "Use Anywhere Door and Air Cannon to set up Gadget Storm.",
    "stats": {
      "hp": 1050,
      "power": 0.95,
      "defense": 1.05,
      "speed": 5.8,
      "intelligence": 0.85,
      "reaction": 0.65,
      "energyRegen": 7,
      "balance": 1.21
    },
    "look": {
      "body": "#0095df",
      "accent": "#fff3e0",
      "skin": "#4a4e69",
      "glow": "#76cfff",
      "height": 0.7611,
      "bulk": 1.35,
      "head": "robot",
      "extra": [
        "antenna",
        "belly"
      ]
    },
    "abilities": [
      {
        "mech": "teleport",
        "name": "Anywhere Door",
        "mode": "behind",
        "color": "#d9785a",
        "desc": "Opens a door behind you and steps out of it."
      },
      {
        "mech": "projectile",
        "name": "Air Cannon",
        "color": "#caf0f8",
        "damage": 90,
        "speed": 27,
        "radius": 0.52,
        "tags": [
          "energy",
          "projectile",
          "wind"
        ],
        "desc": "Fire a pressure ring that pushes opponents back.",
        "kb": 10
      },
      {
        "mech": "size",
        "name": "Small Light",
        "target": "enemy",
        "scale": 0.6,
        "duration": 5,
        "color": "#ffd166",
        "desc": "Shrinks the opponent: shorter reach, weaker hits."
      },
      {
        "mech": "throwObject",
        "name": "Four-Dimensional Pocket",
        "damage": 120,
        "color": "#ffd166",
        "desc": "Launch a gadget from the pocket and knock your opponent down."
      }
    ],
    "ultimate": {
      "mech": "projectile",
      "name": "Gadget Storm",
      "count": 12,
      "spread": 0.65,
      "homing": 2.4,
      "damage": 30,
      "speed": 16,
      "castTime": 0.6,
      "color": "#ffd250",
      "tags": [
        "physical",
        "projectile"
      ],
      "desc": "Send twelve homing gadgets in a widening burst."
    },
    "transform": {
      "mech": "transform",
      "name": "Gadget Overdrive",
      "color": "#46ceff",
      "power": 1.12,
      "speed": 1.12,
      "defense": 1.15,
      "heal": 0,
      "bonus": "energy",
      "desc": "+12% power, +12% speed, +15% defense for this round. Refills energy."
    },
    "hitbox": {
      "radius": 0.48,
      "height": 1.37
    }
  },
  {
    "id": "goku",
    "name": "Goku",
    "style": "Saiyan martial artist",
    "personality": "ADAPTIVE",
    "description": "Use Kamehameha and Instant Transmission to set up Spirit Bomb.",
    "stats": {
      "hp": 1100,
      "power": 1.15,
      "defense": 1,
      "speed": 7,
      "intelligence": 0.7,
      "reaction": 0.8,
      "energyRegen": 6.5,
      "balance": 0.92
    },
    "look": {
      "body": "#0f4c5c",
      "accent": "#f1faee",
      "skin": "#e0ac69",
      "glow": "#ffe66d",
      "height": 1.0444,
      "bulk": 1.05,
      "head": "topknot",
      "hair": "#1b1b1b",
      "extra": []
    },
    "abilities": [
      {
        "mech": "beam",
        "name": "Kamehameha",
        "damage": 170,
        "color": "#59caff",
        "desc": "Cups his hands, charges, and fires a blue wave. Can clash with other beams.",
        "castTime": 0.48
      },
      {
        "mech": "teleport",
        "name": "Instant Transmission",
        "mode": "behind",
        "color": "#ffe66d",
        "desc": "Too fast to see: appears behind the opponent."
      },
      {
        "mech": "flight",
        "name": "Sky Dance",
        "color": "#f1faee",
        "desc": "Walks on the air."
      },
      {
        "mech": "flurry",
        "name": "Meteor Combination",
        "hits": 5,
        "damage": 90,
        "cooldown": 15,
        "color": "#ffe66d",
        "desc": "Five alternating strikes ending in a knockdown.",
        "pattern": "zigzag"
      }
    ],
    "ultimate": {
      "mech": "meteor",
      "name": "Spirit Bomb",
      "radius": 4.2,
      "damage": 310,
      "delay": 1.05,
      "castTime": 1,
      "color": "#87ddff",
      "tags": [
        "energy",
        "meteor"
      ],
      "desc": "Gathers energy from everything around him into one giant orb, then drops it."
    },
    "transform": {
      "mech": "transform",
      "name": "Ultra Instinct",
      "color": "#dbedff",
      "power": 1.15,
      "speed": 1.23,
      "defense": 1.1,
      "heal": 0,
      "bonus": "evade",
      "desc": "+15% power, +23% speed, +10% defense for this round. Brief invulnerability."
    },
    "hitbox": {
      "radius": 0.36,
      "height": 1.88
    }
  },
  {
    "id": "thanos",
    "name": "Thanos",
    "passives": [
      "armor"
    ],
    "style": "Infinity Gauntlet",
    "personality": "TACTICAL",
    "description": "Use Space Stone and Time Stone to set up The Snap.",
    "stats": {
      "hp": 1500,
      "power": 1.3,
      "defense": 1.25,
      "speed": 5,
      "intelligence": 0.8,
      "reaction": 0.55,
      "energyRegen": 5.5,
      "balance": 1.14
    },
    "look": {
      "body": "#2b2d42",
      "accent": "#d4a373",
      "skin": "#6c757d",
      "glow": "#e0703a",
      "height": 1.2833,
      "bulk": 1.5,
      "head": "bald",
      "extra": [
        "horns",
        "crystals",
        "pads"
      ]
    },
    "abilities": [
      {
        "mech": "gravity",
        "name": "Space Stone",
        "damage": 90,
        "color": "#8a5426",
        "desc": "Makes the ground around the opponent twenty times heavier."
      },
      {
        "mech": "timeDilation",
        "name": "Time Stone",
        "duration": 2.5,
        "factor": 0.45,
        "color": "#06d6a0",
        "desc": "Slows the opponent down to a crawl."
      },
      {
        "mech": "teleport",
        "name": "Reality Shift",
        "mode": "behind",
        "color": "#4361ee",
        "desc": "Folds space and steps through it."
      },
      {
        "mech": "shockwave",
        "name": "Power Stone",
        "damage": 115,
        "radius": 5.5,
        "color": "#e0703a",
        "tags": [
          "shockwave",
          "energy"
        ],
        "desc": "The power crystal flares and blasts everything around him."
      }
    ],
    "ultimate": {
      "mech": "aoe",
      "name": "The Snap",
      "radius": 7,
      "damage": 320,
      "castTime": 1.1,
      "knockdown": true,
      "color": "#bd81fc",
      "tags": [
        "aoe",
        "energy"
      ],
      "desc": "Snap to blast enemies within seven metres."
    },
    "transform": {
      "mech": "transform",
      "name": "Infinity Gauntlet",
      "color": "#f9bf41",
      "power": 1.25,
      "speed": 1.04,
      "defense": 1.19,
      "heal": 0,
      "bonus": "shield",
      "desc": "+25% power, +4% speed, +19% defense for this round. Grants a temporary barrier."
    },
    "hitbox": {
      "radius": 0.54,
      "height": 2.31
    }
  },
  {
    "id": "spider-man",
    "name": "Spider-Man",
    "passives": [
      "quickCooldowns"
    ],
    "style": "Web slinger",
    "personality": "UNPREDICTABLE",
    "description": "Use Web Yank and Web Shot to set up Web Barrage.",
    "stats": {
      "hp": 950,
      "power": 0.95,
      "defense": 0.9,
      "speed": 7.8,
      "intelligence": 0.75,
      "reaction": 0.9,
      "energyRegen": 7,
      "balance": 1.45
    },
    "look": {
      "body": "#1b4332",
      "accent": "#ffd60a",
      "skin": "#c68642",
      "glow": "#e9ff70",
      "height": 0.9889,
      "bulk": 0.85,
      "head": "hood",
      "hair": "#222222",
      "extra": [
        "goggles"
      ]
    },
    "abilities": [
      {
        "mech": "pull",
        "name": "Web Yank",
        "damage": 50,
        "color": "#e8f3ff",
        "tags": [
          "pull",
          "projectile",
          "physical"
        ],
        "desc": "Sticks a thread on the opponent and yanks them in.",
        "stun": 0.72,
        "range": 15,
        "speed": 32
      },
      {
        "mech": "projectile",
        "name": "Web Shot",
        "count": 5,
        "spread": 0.12,
        "damage": 30,
        "speed": 28,
        "cooldown": 4,
        "color": "#f3f6ff",
        "tags": [
          "physical",
          "projectile"
        ],
        "desc": "A rapid web burst briefly stuns on contact.",
        "stun": 0.45,
        "kb": 1
      },
      {
        "mech": "speed",
        "name": "Spider Reflexes",
        "mult": 1.45,
        "color": "#e9ff70",
        "desc": "Feels attacks coming: moves and strikes faster."
      },
      {
        "mech": "shockwave",
        "name": "Spider Slam",
        "damage": 100,
        "radius": 4.5,
        "color": "#ffd60a",
        "desc": "Swings in on a thread feet-first and knocks everyone back."
      }
    ],
    "ultimate": {
      "mech": "flurry",
      "name": "Web Barrage",
      "hits": 10,
      "damage": 270,
      "color": "#e9ff70",
      "desc": "Orbit the target with ten rapid strikes.",
      "pattern": "orbit"
    },
    "transform": {
      "mech": "transform",
      "name": "Spider-Sense",
      "color": "#effaff",
      "power": 1.1,
      "speed": 1.25,
      "defense": 1.11,
      "heal": 0,
      "bonus": "evade",
      "desc": "+10% power, +25% speed, +11% defense for this round. Brief invulnerability."
    },
    "hitbox": {
      "radius": 0.36,
      "height": 1.78
    }
  },
  {
    "id": "saitama",
    "name": "Saitama",
    "passives": [
      "armor"
    ],
    "style": "Hero for fun",
    "personality": "DEFENSIVE",
    "description": "Use Consecutive Normal Punches and Serious Side Steps to set up Serious Punch.",
    "stats": {
      "hp": 1250,
      "power": 1.35,
      "defense": 1.2,
      "speed": 6.6,
      "intelligence": 0.5,
      "reaction": 0.7,
      "energyRegen": 5,
      "balance": 1.21
    },
    "look": {
      "body": "#adb5bd",
      "accent": "#e63946",
      "skin": "#f1c27d",
      "glow": "#ffffff",
      "height": 1.0,
      "bulk": 1,
      "head": "bald",
      "extra": [
        "headband"
      ]
    },
    "abilities": [
      {
        "mech": "flurry",
        "name": "Consecutive Normal Punches",
        "hits": 8,
        "damage": 150,
        "cooldown": 10,
        "color": "#ffffff",
        "desc": "Eight rapid punches from a fixed angle.",
        "pattern": "straight"
      },
      {
        "mech": "speed",
        "name": "Serious Side Steps",
        "mult": 1.6,
        "color": "#e63946",
        "desc": "Runs like the supermarket is about to close."
      },
      {
        "mech": "shockwave",
        "name": "Normal Punch",
        "damage": 95,
        "radius": 5,
        "color": "#ffffff",
        "desc": "A single punch sends out a shockwave."
      },
      {
        "mech": "shield",
        "name": "Unfazed",
        "amount": 240,
        "color": "#dee2e6",
        "desc": "Takes hits without noticing."
      }
    ],
    "ultimate": {
      "mech": "projectile",
      "name": "Serious Punch",
      "radius": 1.6,
      "damage": 330,
      "speed": 37,
      "range": 24,
      "castTime": 0.8,
      "color": "#ffffff",
      "tags": [
        "physical",
        "projectile",
        "heavy"
      ],
      "desc": "A single shock front with extreme knockback.",
      "kb": 16
    },
    "transform": {
      "mech": "transform",
      "name": "Serious Mode",
      "color": "#ff6633",
      "power": 1.32,
      "speed": 1.06,
      "defense": 1.09,
      "heal": 0,
      "bonus": "stamina",
      "desc": "+32% power, +6% speed, +9% defense for this round. Refills stamina."
    },
    "hitbox": {
      "radius": 0.34,
      "height": 1.8
    }
  },
  {
    "id": "superman",
    "name": "Superman",
    "style": "Kryptonian protector",
    "personality": "ADAPTIVE",
    "description": "Use Heat Vision and Freeze Breath to set up Kryptonian Comet.",
    "stats": {
      "hp": 1200,
      "power": 1.2,
      "defense": 1.15,
      "speed": 6.4,
      "intelligence": 0.7,
      "reaction": 0.75,
      "energyRegen": 6,
      "balance": 1.3
    },
    "look": {
      "body": "#0a9396",
      "accent": "#e9d8a6",
      "skin": "#c68642",
      "glow": "#ffd166",
      "height": 1.0833,
      "bulk": 1.05,
      "head": "ponytail",
      "hair": "#3d2b1f",
      "extra": [
        "cape"
      ]
    },
    "abilities": [
      {
        "mech": "beam",
        "name": "Heat Vision",
        "damage": 165,
        "duration": 0.7,
        "color": "#ff362a",
        "tags": [
          "energy",
          "beam",
          "fire"
        ],
        "desc": "Twin heat beams from his eyes."
      },
      {
        "mech": "ice",
        "name": "Freeze Breath",
        "damage": 50,
        "freeze": 1.6,
        "color": "#caf0f8",
        "desc": "A freezing breath that locks the opponent in ice."
      },
      {
        "mech": "shockwave",
        "name": "Sonic Clap",
        "damage": 100,
        "radius": 5,
        "color": "#ffd166",
        "desc": "Clap to send a shockwave across the ground."
      },
      {
        "mech": "regen",
        "name": "Solar Recovery",
        "amount": 150,
        "color": "#ffd166",
        "desc": "Soaks up light to heal."
      }
    ],
    "ultimate": {
      "mech": "meteor",
      "name": "Kryptonian Comet",
      "radius": 3.6,
      "damage": 300,
      "delay": 1.2,
      "track": 0.5,
      "castTime": 0.6,
      "color": "#ffd166",
      "tags": [
        "energy",
        "meteor"
      ],
      "desc": "Flies out of sight, then comes down like a falling star."
    },
    "transform": {
      "mech": "transform",
      "name": "Solar Charge",
      "color": "#ffd44b",
      "power": 1.17,
      "speed": 1.1,
      "defense": 1.18,
      "heal": 0,
      "bonus": "regen",
      "desc": "+17% power, +10% speed, +18% defense for this round. Restores health over time."
    },
    "hitbox": {
      "radius": 0.35,
      "height": 1.95
    }
  },
  {
    "id": "naruto",
    "name": "Naruto Uzumaki",
    "style": "Leaf shinobi",
    "personality": "AGGRESSIVE",
    "description": "Use Shadow Clone Jutsu and Rasengan to set up Rasenshuriken.",
    "stats": {
      "hp": 1050,
      "power": 1.05,
      "defense": 0.95,
      "speed": 7.3,
      "intelligence": 0.65,
      "reaction": 0.75,
      "energyRegen": 7,
      "balance": 0.98
    },
    "look": {
      "body": "#22223b",
      "accent": "#4cc9f0",
      "skin": "#e0ac69",
      "glow": "#4cc9f0",
      "height": 0.9667,
      "bulk": 0.9,
      "head": "spiky",
      "hair": "#9d0208",
      "extra": [
        "facemask",
        "scarf"
      ]
    },
    "abilities": [
      {
        "mech": "clones",
        "name": "Shadow Clone Jutsu",
        "count": 4,
        "damage": 35,
        "color": "#4cc9f0",
        "desc": "Four copies of him jump in at once."
      },
      {
        "mech": "projectile",
        "name": "Rasengan",
        "damage": 95,
        "speed": 16,
        "radius": 0.54,
        "range": 12,
        "color": "#62cdff",
        "tags": [
          "energy",
          "projectile",
          "wind"
        ],
        "desc": "A spinning ball of wind in his palm.",
        "homing": 1.4,
        "kb": 8
      },
      {
        "mech": "teleport",
        "name": "Body Flicker",
        "mode": "flank",
        "color": "#adb5bd",
        "desc": "Vanishes in smoke and appears at your side."
      },
      {
        "mech": "speed",
        "name": "Chakra Rush",
        "mult": 1.5,
        "color": "#90e0ef",
        "desc": "Runs on the wind."
      }
    ],
    "ultimate": {
      "mech": "projectile",
      "name": "Rasenshuriken",
      "radius": 0.94,
      "damage": 290,
      "speed": 18,
      "castTime": 0.8,
      "color": "#81dcff",
      "tags": [
        "energy",
        "projectile",
        "wind"
      ],
      "desc": "A spinning star of wind as big as a car."
    },
    "transform": {
      "mech": "transform",
      "name": "Sage Mode",
      "color": "#ff922b",
      "power": 1.17,
      "speed": 1.17,
      "defense": 1.09,
      "heal": 0,
      "bonus": "energy",
      "desc": "+17% power, +17% speed, +9% defense for this round. Refills energy."
    },
    "hitbox": {
      "radius": 0.34,
      "height": 1.74
    }
  },
  {
    "id": "iron-man",
    "name": "Iron Man",
    "passives": [
      "plating"
    ],
    "style": "Armored inventor",
    "personality": "ARROGANT",
    "description": "Use Repulsor and Micro Missiles to set up Unibeam.",
    "stats": {
      "hp": 1100,
      "power": 1.1,
      "defense": 1.15,
      "speed": 6.2,
      "intelligence": 0.9,
      "reaction": 0.75,
      "energyRegen": 6.5,
      "balance": 1.16
    },
    "look": {
      "body": "#343a40",
      "accent": "#00b4d8",
      "skin": "#495057",
      "glow": "#90e0ef",
      "height": 1.0889,
      "bulk": 1.15,
      "head": "visor",
      "extra": [
        "pads",
        "backpack"
      ]
    },
    "abilities": [
      {
        "mech": "projectile",
        "name": "Repulsor",
        "damage": 80,
        "speed": 32,
        "cooldown": 2.6,
        "color": "#90e0ef",
        "desc": "Energy blast from the glove.",
        "kb": 7
      },
      {
        "mech": "fireExplosion",
        "name": "Micro Missiles",
        "count": 3,
        "spread": 1.4,
        "damage": 55,
        "radius": 2.2,
        "delay": 0.7,
        "color": "#ffb703",
        "tags": [
          "fire",
          "explosion",
          "explosive"
        ],
        "desc": "Three tiny missiles from the shoulder pods."
      },
      {
        "mech": "flight",
        "name": "Boot Thrusters",
        "color": "#ffb703",
        "desc": "Jet boots lift him off the arena."
      },
      {
        "mech": "drones",
        "name": "Drone Swarm",
        "count": 3,
        "damage": 22,
        "color": "#00b4d8",
        "desc": "Three drones provide covering fire."
      }
    ],
    "ultimate": {
      "mech": "beam",
      "name": "Unibeam",
      "damage": 320,
      "duration": 1.1,
      "radius": 0.9,
      "castTime": 1.1,
      "color": "#90e0ef",
      "tags": [
        "energy",
        "beam"
      ],
      "desc": "Every watt in the suit, in one beam."
    },
    "transform": {
      "mech": "transform",
      "name": "Arc Reactor Overdrive",
      "color": "#74ebff",
      "power": 1.19,
      "speed": 1.12,
      "defense": 1.1,
      "heal": 0,
      "bonus": "energy",
      "desc": "+19% power, +12% speed, +10% defense for this round. Refills energy."
    },
    "hitbox": {
      "radius": 0.38,
      "height": 1.96
    }
  },
  {
    "id": "gojo",
    "name": "Satoru Gojo",
    "passives": [
      "quickCooldowns"
    ],
    "style": "Limitless sorcerer",
    "personality": "ARROGANT",
    "description": "Use Infinity and Blue to set up Hollow Purple.",
    "stats": {
      "hp": 1000,
      "power": 1.15,
      "defense": 0.9,
      "speed": 6.6,
      "intelligence": 0.95,
      "reaction": 0.9,
      "energyRegen": 7,
      "balance": 1.45
    },
    "look": {
      "body": "#332c42",
      "accent": "#d9cfae",
      "skin": "#f1d3b3",
      "glow": "#a9c4a4",
      "height": 1.0722,
      "bulk": 0.9,
      "head": "slick",
      "hair": "#564c68",
      "extra": [
        "shades"
      ]
    },
    "abilities": [
      {
        "mech": "reflect",
        "name": "Infinity",
        "duration": 1.1,
        "color": "#d9cfae",
        "desc": "Attacks stop just short of him and bounce away."
      },
      {
        "mech": "gravity",
        "name": "Blue",
        "damage": 85,
        "color": "#398fff",
        "desc": "A point that pulls everything into itself."
      },
      {
        "mech": "aoe",
        "name": "Red",
        "radius": 5,
        "damage": 110,
        "color": "#ff393d",
        "tags": [
          "aoe",
          "energy"
        ],
        "desc": "Repel nearby enemies with a burst of reversed energy.",
        "repel": 12
      },
      {
        "mech": "timeDilation",
        "name": "Unlimited Void",
        "duration": 2.6,
        "factor": 0.4,
        "color": "#d9cfae",
        "desc": "Traps the opponent in a moment that never ends."
      }
    ],
    "ultimate": {
      "mech": "projectile",
      "name": "Hollow Purple",
      "radius": 1.08,
      "damage": 300,
      "speed": 18,
      "homing": 0.6,
      "range": 26,
      "castTime": 1,
      "color": "#8b48ee",
      "tags": [
        "energy",
        "projectile"
      ],
      "desc": "Two forces collide into an orb that erases what it touches."
    },
    "transform": {
      "mech": "transform",
      "name": "Six Eyes",
      "color": "#70b9ff",
      "power": 1.15,
      "speed": 1.13,
      "defense": 1.17,
      "heal": 0,
      "bonus": "reflect",
      "desc": "+15% power, +13% speed, +17% defense for this round. Briefly reflects projectiles."
    },
    "hitbox": {
      "radius": 0.3,
      "height": 1.93
    }
  },
  {
    "id": "thor",
    "name": "Thor",
    "style": "God of Thunder",
    "personality": "AGGRESSIVE",
    "description": "Use Lightning Strike and Hammer Throw to set up Bifrost.",
    "stats": {
      "hp": 1300,
      "power": 1.2,
      "defense": 1.1,
      "speed": 5.8,
      "intelligence": 0.55,
      "reaction": 0.6,
      "energyRegen": 6,
      "balance": 0.95
    },
    "look": {
      "body": "#3d405b",
      "accent": "#9c6644",
      "skin": "#e5b99a",
      "glow": "#4cc9f0",
      "height": 1.1111,
      "bulk": 1.3,
      "head": "viking",
      "hair": "#b08968",
      "extra": [
        "beard",
        "axe"
      ]
    },
    "abilities": [
      {
        "mech": "meteor",
        "name": "Lightning Strike",
        "kind": "lightning",
        "radius": 2.6,
        "damage": 130,
        "delay": 0.8,
        "color": "#bfefff",
        "tags": [
          "electric",
          "meteor"
        ],
        "desc": "Calls lightning down on the opponent."
      },
      {
        "mech": "projectile",
        "name": "Hammer Throw",
        "damage": 85,
        "speed": 22,
        "radius": 0.55,
        "color": "#9fdcff",
        "tags": [
          "physical",
          "electric",
          "projectile"
        ],
        "desc": "Throw the hammer. It returns for a second pass.",
        "returning": true
      },
      {
        "mech": "flight",
        "name": "Hammer Flight",
        "color": "#4cc9f0",
        "desc": "Rides the wind above the arena."
      },
      {
        "mech": "electricAoe",
        "name": "Storm Surge",
        "damage": 105,
        "color": "#7fd8ff",
        "desc": "Lightning crackles all around him. Wet targets take more."
      }
    ],
    "ultimate": {
      "mech": "beam",
      "name": "Bifrost",
      "damage": 300,
      "duration": 1,
      "radius": 0.8,
      "castTime": 1,
      "color": "#bfefff",
      "tags": [
        "electric",
        "energy",
        "beam"
      ],
      "desc": "Channel a storm through Mjolnir."
    },
    "transform": {
      "mech": "transform",
      "name": "Thunder God",
      "color": "#b1ddff",
      "power": 1.22,
      "speed": 1.1,
      "defense": 1.12,
      "heal": 0,
      "bonus": "shield",
      "desc": "+22% power, +10% speed, +12% defense for this round. Grants a temporary barrier."
    },
    "hitbox": {
      "radius": 0.37,
      "height": 2
    }
  },
  {
    "id": "batman",
    "name": "Batman",
    "passives": [
      "quickCooldowns"
    ],
    "style": "Gotham detective",
    "personality": "TACTICAL",
    "description": "Use Batarang and Explosive Gel to set up Dark Knight Combo.",
    "stats": {
      "hp": 1050,
      "power": 1,
      "defense": 1.05,
      "speed": 6.5,
      "intelligence": 1,
      "reaction": 0.85,
      "energyRegen": 6.5,
      "balance": 1.28
    },
    "look": {
      "body": "#14213d",
      "accent": "#4a4e69",
      "skin": "#e0ac69",
      "glow": "#fca311",
      "height": 1.0556,
      "bulk": 1.05,
      "head": "cowl",
      "extra": [
        "cape"
      ]
    },
    "abilities": [
      {
        "mech": "projectile",
        "name": "Batarang",
        "count": 3,
        "spread": 0.3,
        "damage": 34,
        "speed": 28,
        "color": "#fca311",
        "tags": [
          "physical",
          "projectile",
          "slash"
        ],
        "desc": "Three wing-shaped darts."
      },
      {
        "mech": "fireExplosion",
        "name": "Explosive Gel",
        "damage": 105,
        "radius": 2.8,
        "delay": 0.9,
        "color": "#fca311",
        "desc": "Sticks a charge to the floor. Then it goes off."
      },
      {
        "mech": "invisibility",
        "name": "Smoke Pellet",
        "color": "#6c757d",
        "desc": "Disappears in smoke."
      },
      {
        "mech": "pull",
        "name": "Grapnel",
        "color": "#adb5bd",
        "tags": [
          "pull",
          "projectile",
          "physical"
        ],
        "desc": "Grappling line that drags the opponent in."
      }
    ],
    "ultimate": {
      "mech": "flurry",
      "name": "Dark Knight Combo",
      "hits": 9,
      "damage": 230,
      "color": "#fca311",
      "desc": "Nine strikes, each one planned.",
      "pattern": "zigzag"
    },
    "transform": {
      "mech": "transform",
      "name": "Tactical Armor",
      "color": "#9daac2",
      "power": 1.11,
      "speed": 1.1,
      "defense": 1.24,
      "heal": 0,
      "bonus": "shield",
      "desc": "+11% power, +10% speed, +24% defense for this round. Grants a temporary barrier."
    },
    "hitbox": {
      "radius": 0.38,
      "height": 1.9
    }
  },
  {
    "id": "ben-10",
    "name": "Ben 10",
    "style": "Omnitrix wielder",
    "personality": "UNPREDICTABLE",
    "description": "Use Way Big and XLR8 to set up Omnitrix Overload.",
    "stats": {
      "hp": 1000,
      "power": 1,
      "defense": 1,
      "speed": 6.8,
      "intelligence": 0.6,
      "reaction": 0.7,
      "energyRegen": 7,
      "balance": 0.87
    },
    "look": {
      "body": "#2a9d8f",
      "accent": "#264653",
      "skin": "#f1c27d",
      "glow": "#80ed99",
      "height": 0.85,
      "bulk": 0.9,
      "head": "cap",
      "hair": "#6f4518",
      "extra": [
        "gauntlet"
      ]
    },
    "abilities": [
      {
        "mech": "size",
        "name": "Way Big",
        "scale": 1.35,
        "duration": 5,
        "target": "self",
        "color": "#80ed99",
        "desc": "Turns into a giant."
      },
      {
        "mech": "speed",
        "name": "XLR8",
        "mult": 1.6,
        "color": "#80ed99",
        "desc": "Turns into something very fast."
      },
      {
        "mech": "shield",
        "name": "Diamondhead",
        "amount": 220,
        "color": "#b5e48c",
        "desc": "Turns into living crystal."
      },
      {
        "mech": "fireExplosion",
        "name": "Heatblast",
        "damage": 100,
        "radius": 3,
        "color": "#ff7b00",
        "desc": "Turns into fire for one big blast."
      }
    ],
    "ultimate": {
      "mech": "aoe",
      "name": "Omnitrix Overload",
      "radius": 7,
      "damage": 290,
      "castTime": 1,
      "color": "#80ed99",
      "tags": [
        "aoe",
        "energy"
      ],
      "desc": "Unleash a close-range surge of Omnitrix energy."
    },
    "transform": {
      "mech": "transform",
      "name": "Alien Power",
      "color": "#85ec31",
      "power": 1.16,
      "speed": 1.16,
      "defense": 1.1400000000000001,
      "heal": 0,
      "bonus": "energy",
      "desc": "+16% power, +16% speed, +14% defense for this round. Refills energy."
    },
    "hitbox": {
      "radius": 0.32,
      "height": 1.53
    }
  },
  {
    "id": "deadpool",
    "name": "Deadpool",
    "passives": [
      "lastStand"
    ],
    "style": "Regenerating mercenary",
    "personality": "UNPREDICTABLE",
    "description": "Use Healing Factor and Double Tap to set up Maximum Effort.",
    "stats": {
      "hp": 1150,
      "power": 1.05,
      "defense": 0.9,
      "speed": 6.8,
      "intelligence": 0.65,
      "reaction": 0.75,
      "energyRegen": 6.5,
      "balance": 1.45
    },
    "look": {
      "body": "#ffb703",
      "accent": "#023047",
      "skin": "#c58c85",
      "glow": "#fb8500",
      "height": 1.0389,
      "bulk": 1,
      "head": "bucket",
      "hair": "#023047",
      "extra": [
        "shades",
        "blades"
      ]
    },
    "abilities": [
      {
        "mech": "regen",
        "name": "Healing Factor",
        "amount": 200,
        "duration": 4,
        "cooldown": 14,
        "color": "#80ffdb",
        "desc": "Heals from anything. Complains the whole time."
      },
      {
        "mech": "projectile",
        "name": "Double Tap",
        "count": 2,
        "spread": 0.04,
        "damage": 60,
        "speed": 32,
        "color": "#fb8500",
        "desc": "Fire two closely spaced shots."
      },
      {
        "mech": "teleport",
        "name": "Teleporter",
        "mode": "flank",
        "color": "#fb8500",
        "desc": "A teleport belt he definitely paid for."
      },
      {
        "mech": "fireExplosion",
        "name": "Frag Grenade",
        "count": 3,
        "spread": 1.6,
        "damage": 62,
        "radius": 2.2,
        "color": "#fb8500",
        "desc": "Juggles three grenades. Drops all three."
      }
    ],
    "ultimate": {
      "mech": "flurry",
      "name": "Maximum Effort",
      "hits": 10,
      "damage": 240,
      "color": "#ffd166",
      "desc": "Both swords out, no plan at all.",
      "pattern": "orbit"
    },
    "transform": {
      "mech": "transform",
      "name": "Maximum Regeneration",
      "color": "#e53449",
      "power": 1.1,
      "speed": 1.15,
      "defense": 1.1,
      "heal": 0,
      "bonus": "regen",
      "desc": "+10% power, +15% speed, +10% defense for this round. Restores health over time."
    },
    "hitbox": {
      "radius": 0.3,
      "height": 1.87
    }
  },
  {
    "id": "luffy",
    "name": "Monkey D. Luffy",
    "style": "Straw Hat captain",
    "personality": "AGGRESSIVE",
    "description": "Use Gum-Gum Grab and Gum-Gum Pistol to set up Gum-Gum Bazooka.",
    "stats": {
      "hp": 1150,
      "power": 1.1,
      "defense": 1,
      "speed": 6.9,
      "intelligence": 0.5,
      "reaction": 0.75,
      "energyRegen": 6.5,
      "balance": 1
    },
    "look": {
      "body": "#f8f9fa",
      "accent": "#e63946",
      "skin": "#f1c27d",
      "glow": "#ffbe0b",
      "height": 0.9833,
      "bulk": 0.95,
      "head": "chef",
      "hair": "#111111",
      "extra": [
        "scarf"
      ]
    },
    "abilities": [
      {
        "mech": "pull",
        "name": "Gum-Gum Grab",
        "range": 13,
        "color": "#ffbe0b",
        "tags": [
          "pull",
          "projectile",
          "physical"
        ],
        "desc": "His arm stretches out and grabs you."
      },
      {
        "mech": "projectile",
        "name": "Gum-Gum Pistol",
        "damage": 80,
        "speed": 29,
        "radius": 0.5,
        "range": 9,
        "color": "#ff9b78",
        "tags": [
          "physical",
          "projectile"
        ],
        "desc": "A punch from across the arena.",
        "kb": 9
      },
      {
        "mech": "shockwave",
        "name": "Gum-Gum Stamp",
        "damage": 95,
        "radius": 5,
        "color": "#ffbe0b",
        "desc": "Bounces up high and lands hard."
      },
      {
        "mech": "reflect",
        "name": "Gum-Gum Balloon",
        "color": "#ffbe0b",
        "desc": "Shots bounce right off him."
      }
    ],
    "ultimate": {
      "mech": "projectile",
      "name": "Gum-Gum Bazooka",
      "radius": 1.8,
      "damage": 300,
      "speed": 20,
      "castTime": 0.9,
      "color": "#e63946",
      "tags": [
        "physical",
        "projectile",
        "heavy"
      ],
      "desc": "Blows up his fist like a balloon and fires it."
    },
    "transform": {
      "mech": "transform",
      "name": "Gear Second",
      "color": "#ffc4cc",
      "power": 1.18,
      "speed": 1.24,
      "defense": 1.04,
      "heal": 0,
      "bonus": "stamina",
      "desc": "+18% power, +24% speed, +4% defense for this round. Refills stamina."
    },
    "hitbox": {
      "radius": 0.33,
      "height": 1.77
    }
  },
  {
    "id": "kratos",
    "name": "Kratos",
    "passives": [
      "armor"
    ],
    "style": "Spartan warrior",
    "personality": "AGGRESSIVE",
    "description": "Use Blades of Chaos and Cyclone of Chaos to set up Wrath of Sparta.",
    "stats": {
      "hp": 1350,
      "power": 1.25,
      "defense": 1.15,
      "speed": 5.8,
      "intelligence": 0.6,
      "reaction": 0.65,
      "energyRegen": 5.5,
      "balance": 0.93
    },
    "look": {
      "body": "#6c584c",
      "accent": "#d4a373",
      "skin": "#8d5524",
      "glow": "#ff5400",
      "height": 1.1111,
      "bulk": 1.3,
      "head": "helmet",
      "hair": "#9d0208",
      "extra": [
        "chains",
        "pads"
      ]
    },
    "abilities": [
      {
        "mech": "pull",
        "name": "Blades of Chaos",
        "color": "#d4a373",
        "tags": [
          "pull",
          "projectile",
          "physical"
        ],
        "desc": "A hooked chain that drags the opponent in."
      },
      {
        "mech": "aoe",
        "name": "Cyclone of Chaos",
        "radius": 4,
        "damage": 115,
        "color": "#ff5400",
        "tags": [
          "aoe",
          "fire",
          "slash"
        ],
        "desc": "Spins burning chains all around him."
      },
      {
        "mech": "shield",
        "name": "Guardian Shield",
        "amount": 240,
        "color": "#d4a373",
        "desc": "Raises his old arena shield."
      },
      {
        "mech": "shockwave",
        "name": "Spartan Stomp",
        "damage": 95,
        "radius": 4.8,
        "color": "#d4a373",
        "desc": "The stomp that ended a thousand fights."
      }
    ],
    "ultimate": {
      "mech": "flurry",
      "name": "Wrath of Sparta",
      "hits": 10,
      "damage": 260,
      "color": "#ff5400",
      "desc": "Ten blows, one for every year of exile.",
      "pattern": "straight"
    },
    "transform": {
      "mech": "transform",
      "name": "Spartan Rage",
      "color": "#ff441e",
      "power": 1.26,
      "speed": 1.06,
      "defense": 1.12,
      "heal": 0,
      "bonus": "regen",
      "desc": "+26% power, +6% speed, +12% defense for this round. Restores health over time."
    },
    "hitbox": {
      "radius": 0.36,
      "height": 2
    }
  },
  {
    "id": "shinchan",
    "name": "Shinchan",
    "passives": [
      "quickCooldowns"
    ],
    "style": "Kindergarten trickster",
    "personality": "UNPREDICTABLE",
    "description": "Use Action Mask Squad and Hide and Seek to set up Kasukabe Chaos.",
    "stats": {
      "hp": 900,
      "power": 0.85,
      "defense": 0.9,
      "speed": 7.4,
      "intelligence": 0.5,
      "reaction": 0.8,
      "energyRegen": 7.5,
      "balance": 1.43
    },
    "look": {
      "body": "#7cb518",
      "accent": "#fb8500",
      "skin": "#f1c27d",
      "glow": "#ffd60a",
      "height": 0.6667,
      "bulk": 1.05,
      "head": "hood",
      "extra": [
        "tail"
      ]
    },
    "abilities": [
      {
        "mech": "clones",
        "name": "Action Mask Squad",
        "count": 3,
        "damage": 42,
        "color": "#ffd60a",
        "desc": "His friends show up and copy everything he does."
      },
      {
        "mech": "invisibility",
        "name": "Hide and Seek",
        "color": "#7cb518",
        "desc": "You will never find him."
      },
      {
        "mech": "projectile",
        "name": "Chocobi Toss",
        "damage": 28,
        "speed": 20,
        "radius": 0.55,
        "color": "#4cc9f0",
        "tags": [
          "physical",
          "projectile",
          "water"
        ],
        "desc": "Toss three snacks in a loose spread.",
        "count": 3,
        "spread": 0.26
      },
      {
        "mech": "shockwave",
        "name": "Butt Bump",
        "damage": 95,
        "radius": 4.5,
        "color": "#ffd60a",
        "desc": "Bump nearby fighters away with a shockwave."
      }
    ],
    "ultimate": {
      "mech": "aoe",
      "name": "Kasukabe Chaos",
      "radius": 6.5,
      "damage": 270,
      "castTime": 0.9,
      "knockdown": true,
      "color": "#ffd60a",
      "tags": [
        "aoe"
      ],
      "desc": "A dance so silly that everyone nearby falls over laughing."
    },
    "transform": {
      "mech": "transform",
      "name": "Action Mask Spirit",
      "color": "#ffd240",
      "power": 1.12,
      "speed": 1.21,
      "defense": 1.09,
      "heal": 0,
      "bonus": "evade",
      "desc": "+12% power, +21% speed, +9% defense for this round. Brief invulnerability."
    },
    "hitbox": {
      "radius": 0.49,
      "height": 1.2
    }
  },
  {
    "id": "homelander",
    "name": "Homelander",
    "passives": [
      "plating"
    ],
    "style": "Vought powerhouse",
    "personality": "ARROGANT",
    "description": "Use Laser Vision and Flight to set up Supersonic Dive.",
    "stats": {
      "hp": 1250,
      "power": 1.25,
      "defense": 1.1,
      "speed": 6.3,
      "intelligence": 0.6,
      "reaction": 0.7,
      "energyRegen": 6,
      "balance": 1.27
    },
    "look": {
      "body": "#f8f9fa",
      "accent": "#ffc300",
      "skin": "#f1c27d",
      "glow": "#ff595e",
      "height": 1.0611,
      "bulk": 1.1,
      "head": "slick",
      "hair": "#ffd166",
      "extra": [
        "cape"
      ]
    },
    "abilities": [
      {
        "mech": "beam",
        "name": "Laser Vision",
        "damage": 175,
        "color": "#ff3430",
        "tags": [
          "energy",
          "beam",
          "fire"
        ],
        "desc": "Red beams from his eyes. Can clash with other beams."
      },
      {
        "mech": "flight",
        "name": "Flight",
        "color": "#ffc300",
        "desc": "Looks down on everyone. Literally."
      },
      {
        "mech": "shockwave",
        "name": "Sonic Boom",
        "damage": 100,
        "radius": 5,
        "color": "#ffc300",
        "desc": "Lands for the cameras."
      },
      {
        "mech": "fireExplosion",
        "name": "Heat Burst",
        "damage": 110,
        "radius": 2.6,
        "delay": 0.5,
        "color": "#ff595e",
        "desc": "A quick glare that sets the floor under you on fire."
      }
    ],
    "ultimate": {
      "mech": "meteor",
      "name": "Supersonic Dive",
      "kind": "orbital",
      "count": 1,
      "spread": 1.5,
      "radius": 2.6,
      "damage": 300,
      "delay": 0.9,
      "track": 0.6,
      "castTime": 0.6,
      "color": "#ff595e",
      "tags": [
        "energy",
        "meteor",
        "beam",
        "fire"
      ],
      "desc": "Dive onto the target and strike the landing area.",
      "dive": true
    },
    "transform": {
      "mech": "transform",
      "name": "Overdrive",
      "color": "#ff3131",
      "power": 1.24,
      "speed": 1.13,
      "defense": 1.06,
      "heal": 0,
      "bonus": "stamina",
      "desc": "+24% power, +13% speed, +6% defense for this round. Refills stamina."
    },
    "hitbox": {
      "radius": 0.44,
      "height": 1.91
    }
  },
  {
    "id": "sasuke",
    "name": "Sasuke",
    "passives": [
      "quickCooldowns"
    ],
    "style": "Uchiha shinobi",
    "personality": "TACTICAL",
    "description": "Use Shuriken and Fireball Jutsu to set up Chidori Rush.",
    "stats": {
      "hp": 1050,
      "power": 1,
      "defense": 1.05,
      "speed": 6.5,
      "intelligence": 1,
      "reaction": 0.85,
      "energyRegen": 6.5,
      "balance": 1.28
    },
    "look": {
      "body": "#14213d",
      "accent": "#4a4e69",
      "skin": "#e0ac69",
      "glow": "#fca311",
      "height": 0.9833,
      "bulk": 1.05,
      "head": "cowl",
      "extra": [
        "cape"
      ]
    },
    "abilities": [
      {
        "mech": "projectile",
        "name": "Shuriken",
        "count": 3,
        "spread": 0.21,
        "damage": 34,
        "speed": 28,
        "color": "#fca311",
        "tags": [
          "physical",
          "projectile",
          "slash"
        ],
        "desc": "Fan out three spinning blades."
      },
      {
        "mech": "fireExplosion",
        "name": "Fireball Jutsu",
        "damage": 105,
        "radius": 2.8,
        "delay": 0.9,
        "color": "#ff742a",
        "desc": "Detonate a fireball at the target."
      },
      {
        "mech": "teleport",
        "name": "Sharingan Feint",
        "color": "#6c757d",
        "desc": "Slip behind the opponent to set up a combo.",
        "mode": "behind"
      },
      {
        "mech": "pull",
        "name": "Chakra Pull",
        "color": "#ac83e5",
        "tags": [
          "pull",
          "projectile",
          "physical"
        ],
        "desc": "Pull a rival into striking distance."
      }
    ],
    "ultimate": {
      "mech": "flurry",
      "name": "Chidori Rush",
      "hits": 3,
      "damage": 252,
      "color": "#8abfff",
      "desc": "Rush straight in with three lightning strikes.",
      "pattern": "straight"
    },
    "transform": {
      "mech": "transform",
      "name": "Mangekyo Sharingan",
      "color": "#e34864",
      "power": 1.19,
      "speed": 1.17,
      "defense": 1.07,
      "heal": 0,
      "bonus": "reflect",
      "desc": "+19% power, +17% speed, +7% defense for this round. Briefly reflects projectiles."
    },
    "hitbox": {
      "radius": 0.35,
      "height": 1.77
    }
  }
];

export const PERSONALITY_NAMES = ['AGGRESSIVE', 'DEFENSIVE', 'TACTICAL', 'UNPREDICTABLE', 'ARROGANT', 'ADAPTIVE'];

// A blank slot template for the Character Manager.
export function blankFighter(n) {
  return {
    id: 'custom' + n, name: 'New Fighter ' + n, style: 'Custom', personality: 'ADAPTIVE',
    description: 'Describe your fighter.',
    stats: { hp: 1000, power: 1, defense: 1, speed: 6.2, intelligence: 0.7, reaction: 0.7, energyRegen: 6 },
    look: { body: '#444b6e', accent: '#f4a259', skin: '#c98b62', glow: '#9bf6ff', height: 1, bulk: 1, head: 'bald', extra: [] },
    abilities: [
      { mech: 'projectile', name: 'Energy Shot', color: '#9bf6ff' },
      { mech: 'shockwave', name: 'Ground Pound', color: '#f4a259' },
      { mech: 'teleport', name: 'Blink', color: '#9bf6ff' },
      { mech: 'shield', name: 'Barrier', color: '#9bf6ff' },
    ],
    ultimate: { mech: 'beam', name: 'Final Beam', damage: 260, castTime: 1.0, color: '#9bf6ff' },
    transform: null,
  };
}
