import type { SceneObject } from '../types.ts';
import { Butterflies } from './butterflies.ts';

export { Butterflies } from './butterflies.ts';

export function createEffects(): SceneObject[] {
  return [new Butterflies()];
}
