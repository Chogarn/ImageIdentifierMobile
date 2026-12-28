import { BadRequestException, ValidationError } from '@nestjs/common';

// class-validator contesta en inglés ("email must be an email") y la app muestra ese texto
// tal cual. Acá se traducen todos juntos, en vez de repetir un `message` en cada campo.

// cómo se nombra cada campo. Uno que no está acá sale con su nombre técnico.
const LABELS: Record<string, string> = {
  nombre: 'el nombre',
  apellido: 'el apellido',
  telefono: 'el teléfono',
  nombreUsuario: 'el nombre de usuario',
  email: 'el email',
  password: 'la contraseña',
  actual: 'la contraseña actual',
  nueva: 'la contraseña nueva',
  codigo: 'el código',
  apodo: 'el apodo',
  notas: 'las notas',
  intervalDays: 'los días entre riegos',
  reminderHour: 'la hora del aviso',
  reminderMinute: 'los minutos del aviso',
  lastWateredAt: 'la fecha del último riego',
  latitude: 'la ubicación',
  longitude: 'la ubicación',
};

type Translate = (label: string, limit: string) => string;

// en orden de importancia: con un campo vacío fallan varias reglas a la vez, y solo
// sirve decir que falta.
const RULES: [rule: string, translate: Translate][] = [
  ['isNotEmpty', (label) => `Falta ${label}`],
  ['isEmail', () => 'El email no es válido, revisá que esté bien escrito'],
  // la única regla de este tipo es la del código que llega por correo.
  ['matches', () => 'El código tiene 6 números'],
  ['minLength', (label, n) => `Mínimo ${n} caracteres en ${label}`],
  ['maxLength', (label, n) => `Máximo ${n} caracteres en ${label}`],
  ['min', (label, n) => `El mínimo para ${label} es ${n}`],
  ['max', (label, n) => `El máximo para ${label} es ${n}`],
];

// un mensaje por campo.
export function validationMessages(errors: ValidationError[]): string[] {
  return errors.map(({ property, constraints = {} }) => {
    const label = LABELS[property] ?? `"${property}"`;
    const found = RULES.find(([rule]) => rule in constraints);
    if (!found) return `Dato no válido en ${label}`;

    const [rule, translate] = found;
    // el límite solo viene escrito dentro del mensaje original.
    const limit = constraints[rule].match(/\d+/)?.[0] ?? '';
    return translate(label, limit);
  });
}

export const validationExceptionFactory = (errors: ValidationError[]) =>
  new BadRequestException(validationMessages(errors));
