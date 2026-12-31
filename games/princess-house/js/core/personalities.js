/* Personality matrix & Ballroom dance choreography for all 85 Princess House characters. */
import { getCharacterKey } from './assetManifest.js';

export const DANCE_STYLES = Object.freeze({
  disco_bounce: {
    id: 'disco_bounce',
    label: 'Disco Bounce',
    social: 'extrovert',
    temperament: 'silly',
  },
  royal_waltz: {
    id: 'royal_waltz',
    label: 'Royal Waltz',
    social: 'extrovert',
    temperament: 'stoic',
  },
  quirky_shuffle: {
    id: 'quirky_shuffle',
    label: 'Quirky Shuffle',
    social: 'introvert',
    temperament: 'silly',
  },
  slow_sway: {
    id: 'slow_sway',
    label: 'Slow Sway',
    social: 'introvert',
    temperament: 'stoic',
  },
});

const e = (temperament) => Object.freeze({ social: 'extrovert', temperament });
const i = (temperament) => Object.freeze({ social: 'introvert', temperament });

export const CHARACTER_PERSONALITIES = Object.freeze({
  // 15 Princesses
  'princess:cinderella': i('stoic'),
  'princess:elsa': i('stoic'),
  'princess:anna': e('silly'),
  'princess:aurora': i('stoic'),
  'princess:rapunzel': e('silly'),
  'princess:tiana': e('stoic'),
  'princess:snow_white': e('silly'),
  'princess:jasmine': e('stoic'),
  'princess:mulan': i('stoic'),
  'princess:peach': e('stoic'),
  'princess:sofia': e('silly'),
  'princess:alice': i('silly'),
  'princess:megara': i('silly'),
  'princess:tinkerbell': e('silly'),
  'princess:gabby': e('silly'),

  // 8 Animals
  'animal:puppy': e('silly'),
  'animal:kitten': i('silly'),
  'animal:bunny': i('stoic'),
  'animal:baby_box': i('silly'),
  'animal:cakey': e('silly'),
  'animal:mama_box': e('stoic'),
  'animal:mercat': e('stoic'),
  'animal:pandy_paws': e('silly'),

  // 20 PAW Patrol
  'paw_patrol:skye': e('silly'),
  'paw_patrol:chase': e('stoic'),
  'paw_patrol:marshall': e('silly'),
  'paw_patrol:rubble': e('silly'),
  'paw_patrol:rocky': i('stoic'),
  'paw_patrol:zuma': i('silly'),
  'paw_patrol:cali': i('stoic'),
  'paw_patrol:katie': e('stoic'),
  'paw_patrol:ryder': e('stoic'),
  'paw_patrol:barkingburg': e('stoic'),
  'paw_patrol:robo_dog': i('stoic'),
  'paw_patrol:monkey': e('silly'),
  'paw_patrol:turbot': e('silly'),
  'paw_patrol:carlos': e('stoic'),
  'paw_patrol:mighty_skye': e('silly'),
  'paw_patrol:mighty_chase': e('stoic'),
  'paw_patrol:mighty_marshall': e('silly'),
  'paw_patrol:mighty_rubble': e('silly'),
  'paw_patrol:mighty_zuma': i('silly'),
  'paw_patrol:rocky_moto': i('stoic'),

  // 42 Cute Pokemon
  'pokemon:25': e('silly'),
  'pokemon:133': e('silly'),
  'pokemon:700': e('stoic'),
  'pokemon:175': e('silly'),
  'pokemon:39': e('silly'),
  'pokemon:151': i('silly'),
  'pokemon:172': e('silly'),
  'pokemon:300': i('silly'),
  'pokemon:869': e('stoic'),
  'pokemon:906': i('silly'),
  'pokemon:926': e('silly'),
  'pokemon:196': i('stoic'),
  'pokemon:35': e('silly'),
  'pokemon:37': i('stoic'),
  'pokemon:173': i('silly'),
  'pokemon:174': e('silly'),
  'pokemon:182': e('silly'),
  'pokemon:194': i('silly'),
  'pokemon:251': i('stoic'),
  'pokemon:255': e('silly'),
  'pokemon:258': e('silly'),
  'pokemon:298': i('silly'),
  'pokemon:333': i('stoic'),
  'pokemon:363': e('silly'),
  'pokemon:385': i('stoic'),
  'pokemon:393': e('stoic'),
  'pokemon:417': e('silly'),
  'pokemon:427': e('stoic'),
  'pokemon:492': i('stoic'),
  'pokemon:546': i('silly'),
  'pokemon:572': i('stoic'),
  'pokemon:653': i('stoic'),
  'pokemon:669': i('stoic'),
  'pokemon:684': e('silly'),
  'pokemon:702': e('silly'),
  'pokemon:728': e('silly'),
  'pokemon:742': i('silly'),
  'pokemon:761': e('stoic'),
  'pokemon:764': e('stoic'),
  'pokemon:840': i('stoic'),
  'pokemon:872': i('stoic'),
  'pokemon:921': e('silly'),
});

export function getDanceStyleForPersonality(trait) {
  const social = trait?.social === 'introvert' ? 'introvert' : 'extrovert';
  const temperament = trait?.temperament === 'stoic' ? 'stoic' : 'silly';
  if (social === 'extrovert' && temperament === 'silly') return 'disco_bounce';
  if (social === 'extrovert' && temperament === 'stoic') return 'royal_waltz';
  if (social === 'introvert' && temperament === 'silly') return 'quirky_shuffle';
  return 'slow_sway';
}

export function getCharacterPersonality(ref) {
  const key = typeof ref === 'string' ? ref : getCharacterKey(ref);
  const raw = CHARACTER_PERSONALITIES[key] || { social: 'extrovert', temperament: 'silly' };
  const style = getDanceStyleForPersonality(raw);
  return {
    key,
    social: raw.social,
    temperament: raw.temperament,
    style,
  };
}

/**
 * Pure per-frame Ballroom dance motion offset helper (safe for Node unit tests).
 * Returns local planar offsets (dx, dz), vertical hop (dy), facing yaw delta (yawOffset),
 * and subtle body roll/tilt (tiltZ).
 */
export function computeBallroomDanceStep(style, t, phase = 0) {
  const a = t + phase;
  if (style === 'disco_bounce') {
    return {
      dx: Math.sin(a * 2.8) * 0.24,
      dz: Math.cos(a * 5.6) * 0.1,
      dy: Math.abs(Math.sin(a * 6.4)) * 0.14,
      yawOffset: Math.sin(a * 3.2) * 0.55,
      tiltZ: Math.sin(a * 6.4) * 0.13,
    };
  }
  if (style === 'royal_waltz') {
    return {
      dx: Math.cos(a * 1.45) * 0.34,
      dz: Math.sin(a * 1.45) * 0.26,
      dy: Math.abs(Math.sin(a * 2.15)) * 0.055,
      yawOffset: Math.sin(a * 1.45) * 0.42,
      tiltZ: Math.sin(a * 1.45) * 0.06,
    };
  }
  if (style === 'quirky_shuffle') {
    return {
      dx: Math.sin(a * 3.6) * 0.2,
      dz: Math.sin(a * 7.2) * 0.08,
      dy: Math.abs(Math.sin(a * 8.2)) * 0.09,
      yawOffset: Math.sin(a * 4.4) * 0.72,
      tiltZ: Math.sin(a * 8.2) * 0.16,
    };
  }
  // slow_sway (introvert + stoic)
  return {
    dx: Math.sin(a * 0.95) * 0.1,
    dz: Math.cos(a * 0.95) * 0.06,
    dy: Math.abs(Math.sin(a * 1.6)) * 0.025,
    yawOffset: Math.sin(a * 0.95) * 0.2,
    tiltZ: Math.sin(a * 1.2) * 0.045,
  };
}
