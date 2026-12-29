# Plant Identifier — Backend

API REST en **NestJS** que usa la app mobile. Maneja usuarios, guarda las fotos y identifica plantas con **Pl@ntNet**. Los textos de la ficha y los diagnósticos los escribe **Gemma 4**, en Cloudflare Workers AI.

## Stack

NestJS 11 · TypeORM · PostgreSQL 16 (Docker) · JWT (Passport) · bcrypt · `@nestjs/throttler` · Pl@ntNet · Gemma 4 (Cloudflare Workers AI) · Jest

## Endpoints

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| GET | `/` | — | Página que explica la app y lleva a la descarga |
| GET | `/privacidad` | — | Política de privacidad |
| POST | `/auth/register` | — | Crea un usuario (contraseña de 8 a 72 caracteres, con bcrypt) |
| POST | `/auth/login` | — | Devuelve un JWT (403 si falta confirmar el correo) |
| POST | `/auth/verify-email` | — | Confirma el correo con el código y devuelve un JWT |
| POST | `/auth/resend-code` | — | Manda otro código para confirmar el correo |
| POST | `/auth/forgot-password` | — | Manda un código para recuperar la contraseña |
| POST | `/auth/reset-password` | — | Cambia la contraseña con el código y devuelve un JWT |
| GET | `/auth/profile` | JWT | Datos del usuario logueado |
| PATCH | `/auth/profile` | JWT | Cambia nombre, apellido o teléfono |
| POST | `/auth/password` | JWT | Cambia la contraseña y cierra las demás sesiones |
| POST | `/auth/delete-account` | JWT | Borra la cuenta con todos sus datos y fotos (pide la contraseña) |
| POST | `/auth/refresh` | JWT | Token nuevo, con otros 30 días |
| POST | `/identification/identify` | JWT | Sube una foto (multipart, campo `image`) y devuelve la identificación |
| GET | `/identification/history?tipo=` | JWT | Historial del usuario, filtrable por `planta` / `animal` |
| GET | `/identification/:id` | JWT | Una identificación con sus detalles |
| GET | `/identification/:id/image` | JWT | La foto original |
| DELETE | `/identification/:id` | JWT | Borra fotos, textos y ubicación; la fila queda vacía para el tope diario |
| POST | `/identification/:id/diagnose` | JWT | Diagnóstico de salud de una planta con una segunda foto |
| GET | `/identification/:id/diagnoses` | JWT | Diagnósticos de esa planta |
| GET | `/identification/diagnoses/:id/image` | JWT | Foto de un diagnóstico |

Cada usuario solo puede ver y borrar lo suyo.

## Protección de costos y abuso

Pl@ntNet y Cloudflare se usan en sus planes gratis, y el backend se asegura de no salir de ellos:

- **Tope diario** (`FREE_AI_DAILY_LIMIT`, 300 por defecto): cada consulta se anota en la tabla `ai_usage` **antes** de llamar a la IA, de a una por vez, así varios pedidos juntos no pueden pasarse. Borrar plantas o la cuenta no libera cupo: las consultas de una cuenta borrada quedan sin dueño. El día empieza a la medianoche UTC.
- **Tope por persona** (`USER_AI_DAILY_LIMIT`, 40 por defecto). Si la IA falla no se le descuenta (hasta 10 fallos por día), pero sí cuenta para el total.
- **Reserva**: el último tercio del día (100 de 300) queda para quienes hicieron menos de 15 consultas, así unas pocas personas no dejan al resto sin nada.
- **Tope por minuto** (`FREE_AI_RPM_LIMIT`, 20 por defecto): ventana deslizante en memoria.
- **Rate limiting** global y más estricto en login, registro, identificación y diagnóstico.
- Imágenes de 4 MB como máximo, con chequeo de tipo MIME.
- La foto se guarda en Postgres (tabla `photos`) recién cuando la IA respondió bien y en la misma transacción que la identificación: se guardan las dos o ninguna.
- Las fotos solo se sirven a través de endpoints autenticados, nunca como archivos estáticos públicos.

## Cómo identifica

1. A la vez, Pl@ntNet propone las especies y Gemma dice si en la foto hay una planta.
2. Si hay una planta, la especie, la confianza y las alternativas salen de Pl@ntNet. Si Pl@ntNet falla o no la reconoce, se usa la especie que propone Gemma, con confianza media y sin alternativas.
3. Gemma escribe la ficha de esa especie mirando la foto.

El diagnóstico y la ficha de una alternativa los escribe Gemma. Las claves están explicadas en `.env.example`.

**Gemini como alternativa:** con `AI_PROVIDER=gemini` hace todo Google Gemini (`gemini-3.1-flash-lite`), con sus topes `GEMINI_DAILY_LIMIT` y `GEMINI_RPM_LIMIT`. Su plan gratis no se puede usar en una app con usuarios en Europa: solo para desarrollo local.

La app es solo de plantas: un animal sale como no reconocido. `IDENTIFY_ANIMALS=true` los vuelve a activar.

## Correrlo en local

```bash
cp .env.example .env        # y completar JWT_SECRET, DB_PASSWORD y las claves de la IA
docker-compose up -d        # Postgres en el puerto 5433
npm install
npm run start:dev           # crea o actualiza las tablas y arranca en http://localhost:3002
```

## Cambiar las tablas

Las tablas solo cambian con migraciones (`src/database/migrations/`). Después de editar una entidad:

```bash
npm run migration:generate -- src/database/migrations/NombreDelCambio
```

Agregar la migración nueva (y la entidad, si es nueva) a las listas de `src/database/entities.ts`, y aplicarla:

```bash
npm run migration:run
```

Antes de aplicarla hay que leer el archivo generado: si cambia el nombre o el tipo de una columna, TypeORM suele borrarla y crearla de nuevo, con pérdida de datos. `npm run start:dev` aplica las pendientes antes de arrancar; `npm run start` y `npm run start:prod`, no.

## Publicado en Vercel y Neon

Está en https://plant-identifier-two-gules.vercel.app y cada push a `main` lo vuelve a publicar. `vercel.json` fija la región (Frankfurt) y el paso de compilación, que en producción también aplica las migraciones pendientes; si una falla, esa versión no se publica.

Con `DATABASE_URL` (la dirección con pool que da Neon) el backend ignora los `DB_*` y se conecta con SSL. Las migraciones usan la misma dirección sin `-pooler`.

## Scripts

```bash
npm test          # tests unitarios
npm run lint      # ESLint + Prettier
npm run build     # compila a dist/
```
