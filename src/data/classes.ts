import { ClassDefinition, ClassId, FeatDetail, SharedFeat, SkillNode } from '../types/skillTree';

export const CLASS_ORDER: ClassId[] = [
  'cleric',
  'fighter',
  'artificer',
  'bard',
  'barbarian',
];

export const WATCHER_TAB = {
  id: 'watcher' as const,
  name: 'Watcher',
  epithet: 'Party & Access Control',
  sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Watcher_2dc5b0dd.png`,
  accent: '#E2E8F0',
  accentSoft: 'rgba(226, 232, 240, 0.14)',
  accentGlow: 'rgba(226, 232, 240, 0.36)',
};

export const SHARED_AURA_FEATS: SharedFeat[] = [
  {
    id: 'shared-lvl1-seeing-the-aura',
    name: 'Seeing the Aura',
    level: 1,
    detail: {
      intro: 'Auras are invisible to the naked eye. You have learned to quiet your mind and read them.',
      featureTitle: 'Seeing the Aura',
      paragraphs: [
        'As an action, you concentrate and see the auras of creatures within 30 feet until the start of your next turn. If a creature is raging, you see the bear that hugs its outline.',
      ],
    },
  },
  {
    id: 'shared-lvl2-sealed-shell',
    name: 'Sealed Shell',
    level: 2,
    detail: {
      intro: 'The thin aura around your body is no longer just a glow. It closes around you like a shell, and another aura cannot get in.',
      featureTitle: 'Sealed Shell',
      paragraphs: [
        'Once per **long rest**, when another creature\'s **aura** (a Paladin aura, a Spirit aura, a Conduit effect, or any feature that says "aura") would affect you, you can use your **reaction** to shield yourself. You ignore the effects of that aura for **1 minute**.',
      ],
      note: {
        title: 'Aura Effects',
        body: 'The shield protects only you, and only from the aura you chose. Other auras still work on you, and your own aura keeps working on your allies.',
      },
    },
  },
];

function templateDetail(level: number, choiceLabel?: string): FeatDetail {
  return {
    intro: choiceLabel
      ? `Template slot for Level ${level} (${choiceLabel}).`
      : `Template slot for Level ${level} (not defined yet).`,
    paragraphs: ['Perk details will be added here later.'],
  };
}

function buildClassNodes(
  prefix: ClassId,
  lvl1: { name: string; detail: FeatDetail },
  lvl2: { name: string; detail: FeatDetail }
): SkillNode[] {
  const l1Id = `${prefix}-lvl1`;
  const l2Id = `${prefix}-lvl2`;
  const l3c1 = `${prefix}-lvl3-1`;
  const l3c2 = `${prefix}-lvl3-2`;
  const l3c3 = `${prefix}-lvl3-3`;

  return [
    {
      id: l1Id,
      name: lvl1.name,
      level: 1,
      detail: lvl1.detail,
      x: 500,
      y: 535,
      requires: [],
      isKeystone: true,
    },
    {
      id: l2Id,
      name: lvl2.name,
      level: 2,
      detail: lvl2.detail,
      x: 500,
      y: 400,
      requires: [l1Id],
    },
    {
      id: l3c1,
      name: 'Choice 1',
      level: 3,
      detail: templateDetail(3, 'Choice 1'),
      x: 240,
      y: 255,
      requires: [l2Id],
    },
    {
      id: l3c2,
      name: 'Choice 2',
      level: 3,
      detail: templateDetail(3, 'Choice 2'),
      x: 500,
      y: 255,
      requires: [l2Id],
    },
    {
      id: l3c3,
      name: 'Choice 3',
      level: 3,
      detail: templateDetail(3, 'Choice 3'),
      x: 760,
      y: 255,
      requires: [l2Id],
    },
    // Level 4: Choice 1 & 2 of lvl 3 -> Choice 1 & 4 of lvl 4; Choice 3 of lvl 3 -> Choice 2 & 3 of lvl 4
    {
      id: `${prefix}-lvl4-1`,
      name: 'Choice 1',
      level: 4,
      detail: templateDetail(4, 'Choice 1'),
      x: 155,
      y: 105,
      requires: [l3c1, l3c2],
      isKeystone: true,
    },
    {
      id: `${prefix}-lvl4-2`,
      name: 'Choice 2',
      level: 4,
      detail: templateDetail(4, 'Choice 2'),
      x: 385,
      y: 105,
      requires: [l3c3],
      isKeystone: true,
    },
    {
      id: `${prefix}-lvl4-3`,
      name: 'Choice 3',
      level: 4,
      detail: templateDetail(4, 'Choice 3'),
      x: 615,
      y: 105,
      requires: [l3c3],
      isKeystone: true,
    },
    {
      id: `${prefix}-lvl4-4`,
      name: 'Choice 4',
      level: 4,
      detail: templateDetail(4, 'Choice 4'),
      x: 845,
      y: 105,
      requires: [l3c1, l3c2],
      isKeystone: true,
    },
  ];
}

export const CLASSES: Record<ClassId, ClassDefinition> = {
  cleric: {
    id: 'cleric',
    name: 'Cleric',
    epithet: 'Conduit of Mending Aura',
    auraWhisper: 'Find the truth, seek the gods, punish the wrong',
    sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Cleric_1465b09c.png`,
    accent: '#12E688',
    accentSoft: 'rgba(18, 230, 136, 0.15)',
    accentGlow: 'rgba(18, 230, 136, 0.4)',
    nodes: buildClassNodes(
      'cleric',
      {
        name: 'Aura Medic',
        detail: {
          intro: 'Your aura carries the warmth of healing, so you no longer need bandages to tend a wound.',
          featureTitle: 'Kitless Tending',
          paragraphs: [
            "You can use **Battle Medic** without a Healer's Kit. When you do, the aura tends the creature instead, and no use of the kit is expended. You can do this a number of times equal to your **Proficiency Bonus**, and you regain all uses when you finish a long rest.",
          ],
        },
      },
      {
        name: 'Still Divinity',
        detail: {
          intro: 'Your aura quiets and refills the way a still pool fills with rain.',
          featureTitle: 'Quiet Prayer',
          paragraphs: [
            'Once per **long rest**, you can sit in silence with your eyes closed for **1 minute** and regain **one expended use** of Channel Divinity.',
          ],
          note: {
            title: 'Prerequisite',
            body: 'You have the Channel Divinity feature. It adds to the feature, it does not replace it.',
          },
        },
      }
    ),
  },

  fighter: {
    id: 'fighter',
    name: 'Fighter',
    epithet: 'Weighted Steel & Aura',
    auraWhisper: 'Find glory, triumph, over your enemies and your friends',
    sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Fighter_c6e7524e.png`,
    accent: '#5B86EB',
    accentSoft: 'rgba(91, 134, 235, 0.16)',
    accentGlow: 'rgba(91, 134, 235, 0.42)',
    nodes: buildClassNodes(
      'fighter',
      {
        name: 'Heavy Aura',
        detail: {
          intro: 'Your aura settles into the weapon and makes every swing heavier.',
          featureTitle: 'Weighted Swing',
          paragraphs: [
            'Once per turn, when you hit with a weapon that qualifies for Great Weapon Fighting, you can treat **one** damage die that rolled a 1 or a 2 as a **4** instead of a 3.',
          ],
        },
      },
      {
        name: 'Overflowing Surge',
        detail: {
          intro: 'When you push past your limit, the aura spills out of your body and into the next blow.',
          featureTitle: 'Spilled Spirit',
          paragraphs: [
            'When you use Action Surge, the **first weapon attack you hit with** during that turn deals extra damage equal to your **Proficiency Bonus**.',
          ],
          note: {
            title: 'Prerequisite',
            body: 'You have the Action Surge feature. It adds to the feature, it does not replace it.',
          },
        },
      }
    ),
  },

  artificer: {
    id: 'artificer',
    name: 'Artificer',
    epithet: 'Searing Mend & Spirit Cloak',
    auraWhisper: 'Build something new, powerfull and unique',
    sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Artificer_e4cc57e8.png`,
    accent: '#F28885',
    accentSoft: 'rgba(242, 136, 133, 0.16)',
    accentGlow: 'rgba(242, 136, 133, 0.42)',
    nodes: buildClassNodes(
      'artificer',
      {
        name: 'Searing Touch',
        detail: {
          intro: 'Your aura carries the healing warmth, and it can also burn. The same touch that mends an ally can scorch an enemy.',
          featureTitle: 'Burning Mend',
          paragraphs: [
            'You can cast Cure Wounds on a **hostile creature** instead of an ally. When you do, it **uses no spell slot** and counts as a **cantrip**. Make a melee spell attack. On a hit, the target takes **1d8 radiant damage** and no one regains hit points. The damage does not add your spellcasting ability modifier.',
            'The damage rises to **2d8** at 5th level, **3d8** at 11th level, and **4d8** at 17th level.',
          ],
        },
      },
      {
        name: 'Spirit Cloak',
        detail: {
          intro: 'The cloak takes in a thin trace of your aura and keeps it close, ready to wrap around whoever is hurt.',
          featureTitle: 'Mantle of the Spirit',
          paragraphs: [
            'While wearing the cloak, you can use your **reaction** when you or a creature you can see within **10 feet** takes damage. The aura wraps around the target, and that target gains **resistance** to the damage of that one instance.',
            "Once you use this property, you can't use it again until you finish a **long rest**. At **10th level**, the cloak can be used **twice** between long rests.",
          ],
        },
      }
    ),
  },

  bard: {
    id: 'bard',
    name: 'Bard',
    epithet: 'Kindled Pale Flame',
    auraWhisper: 'Sing, perform, until your throat grows sore and your legs tremble.',
    sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Bard_88126cf2.png`,
    accent: '#F5B93E',
    accentSoft: 'rgba(245, 185, 62, 0.16)',
    accentGlow: 'rgba(245, 185, 62, 0.42)',
    nodes: buildClassNodes(
      'bard',
      {
        name: 'Kindled Flame',
        detail: {
          intro: 'Your aura feeds the flame. The pale fire can rise out of you to protect instead of burn.',
          featureTitle: 'Warding Flame',
          paragraphs: [
            'You can cast Sacred Flame on a **willing creature** instead of an enemy. The target makes no saving throw and takes no damage. Instead, the pale fire wraps around them until the start of your next turn, and you choose one:',
          ],
          bullets: [
            { label: 'Steady', text: 'advantage on the next saving throw they make.' },
            { label: 'Shielded', text: '+2 AC against the next attack made against them.' },
          ],
          note: {
            title: 'Duration',
            body: 'The effect ends once it is used.',
          },
        },
      },
      {
        name: 'Aura Wave',
        detail: {
          intro: 'Your aura wraps the people you care about and lets the thunder pass around them.',
          featureTitle: 'Sheltered Allies',
          paragraphs: [
            'When you cast Thunderwave, you can choose up to **a number of creatures equal to your spellcasting ability modifier** (minimum of 1). Those creatures automatically succeed on the saving throw and take no damage from the spell. They are also not pushed.',
          ],
          note: {
            title: 'Prerequisite',
            body: 'You can cast Thunderwave. It adds to the spell, it does not replace it.',
          },
        },
      }
    ),
  },

  barbarian: {
    id: 'barbarian',
    name: 'Barbarian',
    epithet: 'Bear Aura & Unbound Fury',
    auraWhisper: 'Do whatever it takes to survive, whatever the costs are',
    sigilUrl: `${import.meta.env.BASE_URL}assets/aistudio/Barbarian_1e23268c.png`,
    accent: '#D57BF2',
    accentSoft: 'rgba(213, 123, 242, 0.16)',
    accentGlow: 'rgba(213, 123, 242, 0.42)',
    nodes: buildClassNodes(
      'barbarian',
      {
        name: 'Berserker',
        detail: {
          intro: 'Every living body gives off a thin aura, too faint to notice. While you rage, yours wakes and hugs your outline like the shape of a bear.',
          featureTitle: 'Wounds Feed the Spirit',
          paragraphs: [
            'Every wound you take thickens the aura. It does not feel pain, it remembers it, and hands it back as strength.',
            'While you are raging, each time you take damage, your next hit deals **+2 damage**. The bonus is spent on a hit and is kept on a miss.',
          ],
        },
      },
      {
        name: 'Open Yourself',
        detail: {
          intro: 'You drop the shell completely and let the spirit pour out through every wound.',
          featureTitle: 'Nothing Held Back',
          paragraphs: [
            'When you use Reckless Attack, you can also open yourself. Until the start of your next turn, the bonus damage from your **Fury Charges is doubled**, but your **AC becomes 8**.',
          ],
        },
      }
    ),
  },
};
