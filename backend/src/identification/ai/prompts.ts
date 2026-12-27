import {
  DETALLES_ANIMAL_SCHEMA,
  DETALLES_PLANTA_SCHEMA,
} from '../identification-detalles';
import type { Especie } from './species-ai';

// textos y formatos que comparten las dos IAs.

export const PROMPT_DETALLES_PLANTA =
  'completá detallesPlanta (y no detallesAnimal): origen en una oración (de qué región es nativa y en qué ambiente crece); cuidados prácticos y breves (riego, luz, temperatura y un consejo), y en diasRiego un número entero de cada cuántos días regarla en interior en condiciones normales (entre 1 y 30); salud según lo que SE VE en la foto (hojas amarillas, manchas, plagas, etc.): si no se ve ningún problema usá "sana", si la foto no permite evaluarlo usá "no_determinado", y en problema y tratamiento escribí una oración corta (o "Ninguno" si está sana); y si es tóxica para personas o mascotas.';

export const PROMPT_DETALLES_ANIMAL =
  'completá detallesAnimal (y no detallesPlanta): hábitat y alimentación en una oración cada uno, y su peligrosidad para las personas con qué hacer si te lo cruzás.';

export const PROMPT_NOMBRE_COMUN =
  'nombreComun (también en cada alternativa): el nombre popular en español con el que se la conoce en Argentina o Latinoamérica (por ejemplo "Costilla de Adán", no "Monstera deliciosa"); nunca repitas el nombre científico. Cada especie lleva un nombre distinto: si dos comparten el nombre popular, en la alternativa usá otro que la distinga. Solo si de verdad no tiene nombre común en español, usá el más difundido en otro idioma.';

export const DIAGNOSIS_SCHEMA = {
  type: 'object',
  properties: {
    estado: { type: 'string', enum: ['sana', 'problema', 'no_determinado'] },
    problema: { type: 'string' },
    causa: { type: 'string' },
    tratamiento: { type: 'string' },
    urgencia: { type: 'string', enum: ['baja', 'media', 'alta'] },
  },
  required: ['estado', 'problema', 'causa', 'tratamiento', 'urgencia'],
};

export function diagnosisPrompt(planta: Especie): string {
  return [
    `Esta planta es ${planta.nombreComun} (${planta.nombreCientifico}). La foto muestra de cerca una parte de la planta.`,
    'Diagnosticá su salud según lo que SE VE en la foto (hojas amarillas o marrones, manchas, puntas secas, plagas, hongos, podredumbre, etc.) teniendo en cuenta los problemas típicos de esta especie.',
    'Si no se ve ningún problema usá estado "sana" y en problema, causa y tratamiento poné una oración breve (ej: "Ninguno"). Si la foto no permite evaluarla (borrosa, lejos, no se ve la planta) usá "no_determinado" y en tratamiento explicá qué foto sacar.',
    'problema: nombre corto del problema. causa: la causa más probable en una o dos oraciones. tratamiento: qué hacer, en pasos concretos y breves. urgencia: "alta" si la planta puede morir pronto o la plaga se contagia, "media" si conviene actuar esta semana, "baja" si no es grave.',
    'Respondé todo en español.',
  ].join(' ');
}

export function fichaPrompt(
  tipo: 'planta' | 'animal',
  especie: Especie,
  hasPhoto: boolean,
): string {
  const esPlanta = tipo === 'planta';
  return [
    `El usuario indica que ${hasPhoto ? 'esta foto muestra' : 'su identificación es'} ${esPlanta ? 'la planta' : 'el animal'} ${especie.nombreComun} (${especie.nombreCientifico}). Tomalo como cierto.`,
    'Completá familia y una descripción de máximo 2 oraciones, y',
    esPlanta ? PROMPT_DETALLES_PLANTA : PROMPT_DETALLES_ANIMAL,
    hasPhoto
      ? ''
      : 'No hay foto: en salud usá "no_determinado" si corresponde.',
    'Respondé todo en español, en textos cortos.',
  ].join(' ');
}

export function fichaSchema(tipo: 'planta' | 'animal') {
  const detallesKey = tipo === 'planta' ? 'detallesPlanta' : 'detallesAnimal';
  return {
    type: 'object',
    properties: {
      familia: { type: 'string' },
      descripcion: { type: 'string' },
      [detallesKey]:
        tipo === 'planta' ? DETALLES_PLANTA_SCHEMA : DETALLES_ANIMAL_SCHEMA,
    },
    required: ['familia', 'descripcion', detallesKey],
  };
}
