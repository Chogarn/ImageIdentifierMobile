import type { Mail } from './mail.service';

// el código no va en el asunto: se vería en la pantalla bloqueada.
export const verifyMail = (code: string): Mail => ({
  subject: 'Confirmá tu correo en Plant Identifier',
  text: `Hola:

Para terminar de crear tu cuenta en Plant Identifier, escribí este código en la app:

${code}

Vence en 15 minutos y sirve una sola vez. Si no creaste esta cuenta, ignorá este correo y no le pases el código a nadie.
`,
});

export const alreadyRegisteredMail = (): Mail => ({
  subject: 'Ya tenés una cuenta en Plant Identifier',
  text: `Hola:

Alguien quiso crear una cuenta en Plant Identifier con este correo, pero ya tenés una. Entrá con tu contraseña; si no la recordás, tocá "¿Olvidaste tu contraseña?" en la app.

Si no fuiste vos, ignorá este correo: tu cuenta no cambió.
`,
});

export const resetMail = (code: string): Mail => ({
  subject: 'Cambiá tu contraseña de Plant Identifier',
  text: `Hola:

Para elegir una contraseña nueva en Plant Identifier, escribí este código en la app:

${code}

Vence en 15 minutos y sirve una sola vez. Si no lo pediste, ignorá este correo y no le pases el código a nadie: tu contraseña no cambió.
`,
});
