# ImageIdentifier — Backend

API REST en **NestJS** que usa la app mobile. Maneja usuarios, guarda las fotos y le pide a **Gemini** que identifique plantas y animales.

## Stack

NestJS 11 · TypeORM · PostgreSQL 16 (Docker) · JWT (Passport) · bcrypt · `@nestjs/throttler` · Google Gemini (`gemini-3.1-flash-lite`) · Jest

## Endpoints

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| POST | `/auth/register` | — | Crea un usuario (contraseña de 8 a 72 caracteres, con bcrypt) |
| POST | `/auth/login` | — | Devuelve un JWT |
| GET | `/auth/profile` | JWT | Datos del usuario logueado |
| PATCH | `/auth/profile` | JWT | Cambia nombre, apellido o teléfono |
| POST | `/auth/password` | JWT | Cambia la contraseña y cierra las demás sesiones |
| POST | `/auth/delete-account` | JWT | Borra la cuenta con todos sus datos y fotos (pide la contraseña) |
| POST | `/auth/refresh` | JWT | Token nuevo, con otros 30 días |
| POST | `/identification/identify` | JWT | Sube una foto (multipart, campo `image`) y devuelve la identificación |
| GET | `/identification/history?tipo=` | JWT | Historial del usuario, filtrable por `planta` / `animal` |
| GET | `/identification/:id` | JWT | Una identificación con sus detalles |
| GET | `/identification/:id/image` | JWT | La foto original |
| DELETE | `/identification/:id` | JWT | Borrado lógico |
| POST | `/identification/:id/diagnose` | JWT | Diagnóstico de salud de una planta con una segunda foto |
| GET | `/identification/:id/diagnoses` | JWT | Diagnósticos de esa planta |
| GET | `/identification/diagnoses/:id/image` | JWT | Foto de un diagnóstico |

Cada usuario solo puede ver y borrar lo suyo.

## Protección de costos y abuso

La API de Gemini se usa en su capa gratuita, y el backend se asegura de no salir de ella:

- **Tope diario** (`GEMINI_DAILY_LIMIT`, 800 por defecto): antes de cada llamada se cuentan las identificaciones, los diagnósticos y las correcciones del día, incluidas las de cuentas borradas (`deleted_account_usage`, solo la fecha). Las identificaciones borradas también cuentan (`withDeleted`), así que borrar historial no libera cupo.
- **Tope por minuto** (`GEMINI_RPM_LIMIT`, 8 por defecto): ventana deslizante en memoria.
- **Rate limiting** global y más estricto en login, registro, identificación y diagnóstico.
- Imágenes de 5 MB como máximo, con chequeo de tipo MIME.
- La foto se guarda en Postgres (tabla `photos`) recién cuando Gemini respondió bien y en la misma transacción que la identificación: se guardan las dos o ninguna.
- Las fotos solo se sirven a través de endpoints autenticados, nunca como archivos estáticos públicos.

## Correrlo en local

```bash
cp .env.example .env        # y completar GEMINI_API_KEY y JWT_SECRET
docker-compose up -d        # Postgres en el puerto 5433
npm install
npm run start:dev           # http://localhost:3002
```

## Scripts

```bash
npm test          # tests unitarios
npm run lint      # ESLint + Prettier
npm run build     # compila a dist/
```
