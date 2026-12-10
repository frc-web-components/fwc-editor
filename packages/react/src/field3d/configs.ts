import type { Field3dConfig, ObjectConfig } from './types.js';

// Model paths are relative to the Field3d component's `assetPathPrefix`, which
// defaults to the page's folder, so the app serves the models itself.

/** The built-in field models. */
export const field3dConfigs: Field3dConfig[] = [
  {
    game: 'Reefscape',
    src: '3d-models/Field3d_2025.glb',
    rotations: [{ axis: 'x', degrees: 90 }],
    size: [57.57291667, 26.4167],
    unit: 'foot',
  },
  {
    game: 'Crescendo',
    src: '3d-models/Field3d_2024.glb',
    rotations: [
      { axis: 'x', degrees: 90 },
      { axis: 'z', degrees: 180 },
    ],
    size: [54.2708333, 26.9375],
    unit: 'foot',
  },
  {
    game: 'Charged Up',
    src: '3d-models/Field3d_2023.glb',
    rotations: [
      { axis: 'x', degrees: 90 },
      { axis: 'z', degrees: 180 },
    ],
    size: [54.27083, 26.2916],
    unit: 'foot',
  },
  {
    game: 'Rapid React',
    src: '3d-models/Field3d_2022.glb',
    rotations: [{ axis: 'x', degrees: 90 }],
    size: [54, 27],
    unit: 'foot',
  },
  {
    game: 'Infinite Recharge',
    src: '3d-models/Field3d_2021.glb',
    rotations: [
      { axis: 'x', degrees: 90 },
      { axis: 'z', degrees: 90 },
    ],
    size: [52.4375, 26.9375],
    unit: 'foot',
  },
  {
    game: 'Evergreen',
    src: '3d-models/Field3d_Evergreen.glb',
    rotations: [{ axis: 'x', degrees: 90 }],
    size: [54, 27],
    unit: 'foot',
  },
];

/** The built-in robot models. */
export const objectConfigs: ObjectConfig[] = [
  {
    name: 'KitBot',
    src: '3d-models/Robot_KitBot.glb',
    rotations: [{ axis: 'z', degrees: 90 }],
    position: [0.12, 3.15, 0],
  },
  {
    name: 'Duck Bot',
    src: '3d-models/Robot_Duck Bot.glb',
    rotations: [{ axis: 'z', degrees: 90 }],
    position: [0, 0, 0],
  },
  {
    name: 'Crab Bot',
    src: '3d-models/Robot_Crab Bot.glb',
    rotations: [{ axis: 'z', degrees: 180 }],
    position: [0, 0, 0.045],
  },
  {
    name: 'Bot-Bot Awakens (6328)',
    src: '3d-models/Robot_Bot-Bot Awakens (6328).glb',
    rotations: [
      { axis: 'z', degrees: 90 },
      { axis: 'y', degrees: 90 },
    ],
    position: [0, 0, 0],
  },
  {
    name: 'Bot-Bot Strikes Back (6328)',
    src: '3d-models/Robot_Bot-Bot Strikes Back (6328).glb',
    rotations: [
      { axis: 'x', degrees: 90 },
      { axis: 'z', degrees: 90 },
    ],
    position: [0.05, 0, 0.06],
  },
  {
    name: 'REV 2023 Starter Bot',
    src: '3d-models/Robot_REV 2023 Starter Bot.glb',
    rotations: [
      { axis: 'x', degrees: 90 },
      { axis: 'z', degrees: 90 },
    ],
    position: [0, 0, 0],
    components: [
      {
        name: '0',
        src: '3d-models/Robot_REV 2023 Starter Bot_0.glb',
        rotations: [
          { axis: 'x', degrees: 90 },
          { axis: 'z', degrees: 90 },
          { axis: 'y', degrees: 211 },
        ],
        position: [0.645, 0, 0.48],
      },
      {
        name: '1',
        src: '3d-models/Robot_REV 2023 Starter Bot_1.glb',
        rotations: [
          { axis: 'x', degrees: 90 },
          { axis: 'z', degrees: 90 },
        ],
        position: [0.305, 0, -0.37],
      },
    ],
  },
];
