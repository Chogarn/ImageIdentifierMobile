import type { Identification } from '../types';

// cómo se llama una identificación en la app: el apodo que le puso el usuario o la especie.
export function displayName(item: Pick<Identification, 'nombreComun' | 'apodo'>) {
  return item.apodo || item.nombreComun;
}

// la IA no está segura y el usuario todavía no eligió otra especie: se muestra "Podría ser…".
export function isUnsure(
  item: Pick<Identification, 'tipo' | 'nivelConfianza' | 'corregida'>,
): boolean {
  return (
    item.tipo !== 'desconocido' &&
    item.nivelConfianza === 'bajo' &&
    !item.corregida
  );
}
