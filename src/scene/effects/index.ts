import type { SceneObject } from '../types.ts';
import { Butterflies } from './butterflies.ts';
import { Fireflies } from './fireflies.ts';

export { Butterflies } from './butterflies.ts';
export { Fireflies } from './fireflies.ts';

export function createEffects(): SceneObject[] {
  return [new Fireflies(), new Butterflies()];
}
