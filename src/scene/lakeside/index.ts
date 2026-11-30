
import { Bridge } from './bridge.ts';
import { Fish } from './fish.ts';

export { Bridge } from './bridge.ts';
export { Fish } from './fish.ts';

export function createLakesideObjects() {
  return [
    new Bridge(),
    new Fish(),
  ];
}
