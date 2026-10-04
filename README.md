# ImageIdentifier

App para identificar plantas y animales a partir de una foto, usando IA generativa (Gemini). Empezó como un ejercicio de aprendizaje: primero se construyó como app web, y esa misma base se está portando a una app mobile (Expo / React Native), que es el objetivo real del proyecto.

## Estructura del repo

```
backend/    NestJS + TypeORM + Postgres + JWT + Gemini AI
frontend/   Next.js (versión web, referencia / paso intermedio de aprendizaje)
mobile/     Expo + React Native (objetivo real del proyecto)
```

Las tres partes comparten el mismo backend.

## Cómo levantar todo en local

### 1. Backend

Requiere Docker (para Postgres) y Node.

```bash
cd backend
docker-compose up -d       # levanta Postgres
npm install
npm run start:dev          # NestJS en http://localhost:3001
```

Variables de entorno (`backend/.env`, no versionado):

```
PORT=3001
DB_HOST=localhost
DB_PORT=5433                # ver nota de puerto en AGENTS.md
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=image_identifier_mobile
JWT_SECRET=<tu secreto>
GEMINI_API_KEY=<tu api key>
GEMINI_DAILY_LIMIT=800      # techo diario de llamadas a Gemini (cuidar el free tier)
GEMINI_RPM_LIMIT=8          # techo por minuto de llamadas a Gemini
UPLOADS_DIR=uploads         # opcional: carpeta donde se guardan las fotos subidas
```

Las fotos de las identificaciones y diagnósticos se guardan en `backend/uploads/` (no versionada).

### 2. Frontend (web)

```bash
cd frontend
npm install
npm run dev                 # http://localhost:3000 (o el próximo puerto libre)
```

`frontend/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:3001
```

### 3. Mobile (Expo)

```bash
cd mobile
npm install
npx expo start
```

`mobile/src/config/constants.ts` tiene la URL del backend hardcodeada (`10.0.2.2:3001` para emulador Android). Ajustarla si se prueba en iOS o dispositivo físico.

## Funcionalidad

- Registro / login con JWT.
- Identificación de plantas/animales por foto, analizada por Gemini. En mobile, con una cámara propia de la app (botón central de la barra) o desde la galería.
- Ficha de cada identificación con la foto y, según el tipo:
  - **Plantas:** salud según la foto, de dónde es, cuidados (riego, luz, temperatura) y toxicidad.
  - **Animales:** peligrosidad, hábitat y alimentación.
  Todo sale de la misma llamada a Gemini que identifica la foto.
- **Diagnóstico de plantas** (mobile): para una planta ya identificada, sacás una foto de cerca de la parte afectada y Gemini dice el problema, la causa, qué hacer y qué tan urgente es. Queda guardado en la ficha. Cada diagnóstico es una llamada a Gemini y cuenta para el mismo tope diario.
- Colección con filtros (todas / plantas / animales).
- Mobile: barra inferior con Inicio, Salud, Cámara, Colección y Perfil.

## Estado actual

- Auth (registro, login) y el flujo de identificación funcionan de punta a punta en las 3 partes. Las funciones nuevas (fotos guardadas, detalles, diagnóstico, rediseño) están solo en mobile y backend; el frontend web no las usa.
- Backend tiene guardas de seguridad y límites anti-costo para no exceder el free tier de Gemini (ver `backend/AGENTS.md` o el `AGENTS.md` raíz).
- El foco de desarrollo activo es `mobile/`.
