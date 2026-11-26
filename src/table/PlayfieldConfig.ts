export const PLAYFIELD_CONFIG = {
  // Scale: 1 unit = 10 cm (decimeters) for optimal Rapier3D & Three.js shadow precision
  width: 6.2,
  length: 12.4,
  thickness: 0.4,
  wallHeight: 0.65,
  wallThickness: 0.2,

  ballRadius: 0.145,
  ballMass: 1.0,
  ballRestitution: 0.48,
  ballFriction: 0.08,
  ballLinearDamping: 0.12,
  maxBallSpeed: 25.0,

  slopeDegrees: 6.5,
  gravityMagnitude: 46.0,

  plungerLaneWidth: 0.48,
  plungerDividerZStart: -3.6,
  plungerDividerZEnd: 5.8,
  plungerRestZ: 5.45,
  plungerMaxPull: 0.9,

  colors: {
    obsidian: 0x060913,
    cabinet: 0x0b101d,
    chrome: 0xdbe8f5,
    cyan: 0x00f0ff,
    plasmaGreen: 0x39ff14,
    magenta: 0xff00aa,
    amber: 0xffaa00,
  },
} as const;

export function getTiltedGravity(): { x: number; y: number; z: number } {
  const rad = (PLAYFIELD_CONFIG.slopeDegrees * Math.PI) / 180;
  return {
    x: 0,
    y: -PLAYFIELD_CONFIG.gravityMagnitude * Math.cos(rad),
    z: PLAYFIELD_CONFIG.gravityMagnitude * Math.sin(rad),
  };
}
