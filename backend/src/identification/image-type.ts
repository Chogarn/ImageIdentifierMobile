// el tipo de una foto según sus primeros bytes ("magic bytes"), no según lo que dice el teléfono.
// El mimetype del multipart lo escribe el cliente: cualquiera puede mandar un archivo cualquiera
// rotulado image/jpeg. Los bytes del principio del archivo, en cambio, dicen qué es de verdad.
// Solo se reconocen los formatos que acepta Gemini; cualquier otra cosa devuelve null.

export type ImageMimeType =
  'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// HEIC/HEIF son contenedores "ftyp" (como un mp4): la marca de 4 letras dice qué hay adentro.
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'];
const HEIF_BRANDS = ['mif1', 'msf1', 'heif'];

function startsWith(buffer: Buffer, bytes: number[], offset = 0): boolean {
  return bytes.every((byte, i) => buffer[offset + i] === byte);
}

function ascii(buffer: Buffer, start: number, end: number): string {
  return buffer.subarray(start, end).toString('latin1');
}

export function detectImageType(buffer: Buffer): ImageMimeType | null {
  if (buffer.length < 12) return null;

  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buffer, PNG_SIGNATURE)) return 'image/png';
  if (ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 12) === 'WEBP') {
    return 'image/webp';
  }

  if (ascii(buffer, 4, 8) === 'ftyp') {
    const brand = ascii(buffer, 8, 12);
    if (HEIC_BRANDS.includes(brand)) return 'image/heic';
    if (HEIF_BRANDS.includes(brand)) return 'image/heif';
  }

  return null;
}
