import { displayName } from './names';
import type { Identification } from '../types';

export type SortOrder = 'nuevas' | 'viejas' | 'nombre';

// varias fotos de la misma especie. `items` respeta el orden de la lista original.
export interface SpeciesGroup {
  key: string;
  items: Identification[];
}

// sin tildes ni mayúsculas, para que "adan" encuentre "Adán".
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// dos fotos son de la misma especie si coinciden en el nombre científico.
// Si no lo tiene, la foto queda sola en su grupo.
function speciesKey(item: Identification) {
  return normalize(item.nombreCientifico ?? '') || item.id;
}

export function isToxic(item: Identification) {
  return item.detalles?.planta?.toxicidad?.esToxica === 'si';
}

export function searchItems(items: Identification[], query: string) {
  const text = normalize(query);
  if (!text) return items;
  return items.filter(
    (item) =>
      normalize(item.apodo ?? '').includes(text) ||
      normalize(item.nombreComun ?? '').includes(text) ||
      normalize(item.nombreCientifico ?? '').includes(text),
  );
}

export function sortItems(items: Identification[], order: SortOrder) {
  const time = (item: Identification) =>
    item.createdAt ? new Date(item.createdAt).getTime() : 0;
  return [...items].sort((a, b) => {
    if (order === 'nombre') {
      return (
        a.nombreComun.localeCompare(b.nombreComun, 'es') || time(b) - time(a)
      );
    }
    return order === 'viejas' ? time(a) - time(b) : time(b) - time(a);
  });
}

// título de la tarjeta: con varias fotos es la especie; con una sola, su apodo si tiene.
export function groupTitle({ items }: SpeciesGroup) {
  return items.length > 1 ? items[0].nombreComun : displayName(items[0]);
}

// por el título que se ve en la tarjeta (sortItems ordena por especie).
export function sortGroupsByTitle(groups: SpeciesGroup[]) {
  return [...groups].sort((a, b) =>
    groupTitle(a).localeCompare(groupTitle(b), 'es'),
  );
}

export function groupBySpecies(items: Identification[]): SpeciesGroup[] {
  const groups = new Map<string, SpeciesGroup>();
  for (const item of items) {
    const key = speciesKey(item);
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { key, items: [item] });
  }
  return [...groups.values()];
}
