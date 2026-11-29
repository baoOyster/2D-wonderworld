
import type { SceneObject } from '../types.ts';
import { Fireflies } from './fireflies.ts';

export { Fireflies } from './fireflies.ts';

export function createEffects(): SceneObject[] {
  return [
    new Fireflies()
  ];
}
