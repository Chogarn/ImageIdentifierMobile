import type { Identification } from '../types';

// cómo se llama una identificación en la app: el apodo que le puso el usuario o la especie.
export function displayName(item: Pick<Identification, 'nombreComun' | 'apodo'>) {
  return item.apodo || item.nombreComun;
}
