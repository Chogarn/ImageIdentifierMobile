# 🌿 ImageIdentifier

[![CI](https://github.com/Chogarn/ImageIdentifierMobile/actions/workflows/ci.yml/badge.svg)](https://github.com/Chogarn/ImageIdentifierMobile/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo_SDK_57-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?logo=react&logoColor=61DAFB)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?logo=googlegemini&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

App mobile para **identificar plantas y animales con una foto**, usando IA generativa (Google Gemini). Además de decirte qué es, te da una ficha con cuidados, origen y toxicidad (plantas) o peligrosidad, hábitat y alimentación (animales). Y si una planta se ve mal, podés sacarle una foto de cerca para obtener un **diagnóstico de salud** con causa y tratamiento.

Proyecto full-stack personal: app en **Expo / React Native** y API en **NestJS** con **PostgreSQL**.

## Capturas

| Inicio | Ficha | Diagnóstico | Colección | Mapa |
|---|---|---|---|---|
| ![Inicio](docs/screenshots/inicio.png) | ![Ficha](docs/screenshots/ficha.png) | ![Diagnóstico](docs/screenshots/diagnostico.png) | ![Colección](docs/screenshots/coleccion.png) | ![Mapa](docs/screenshots/mapa.png) |

<sub>Datos de ejemplo. Fotos de Wikimedia Commons, recortadas por la app: [lavanda](https://commons.wikimedia.org/wiki/File:Lavandula_angustifolia_%28English_lavender%29_%28SaatPilot%29.jpg) de Steffen Bauer ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), [hibisco](https://commons.wikimedia.org/wiki/File:Starr_080716-9289_Hibiscus_rosa-sinensis.jpg) de Forest & Kim Starr ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), [hornero](https://commons.wikimedia.org/wiki/File:Furnarius_rufus_216322193.jpg) de Ezequiel Racker ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), [carpincho](https://commons.wikimedia.org/wiki/File:Capybara_mother_with_pups.jpg) de Marie Hale ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), [hoja amarilla](https://commons.wikimedia.org/wiki/File:Starr-190305-0249-Ipomoea_pes_caprae_subsp_brasiliensis-with_Cercospora_Leaf_Spot_on_leaves-Waihee_Coastal_Preserve-Maui_%2848296061741%29.jpg) de Forest & Kim Starr ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), [hoja del diagnóstico](https://commons.wikimedia.org/wiki/File:Starr-130915-1581-Ipomoea_pes_caprae_subsp_brasiliensis-leaf_with_Cercospora_leaf_spot-West_Coast-Laysan_%2825132105951%29.jpg) de Forest & Kim Starr ([CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/)) y [costilla de Adán](https://commons.wikimedia.org/wiki/File:Monstera_deliciosa_at_Accademia_del_Bello_%28Elba%29.jpg) de Westernelba (CC0). Mapa: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).</sub>

## Funcionalidades

- **Identificación por foto**: con la cámara propia de la app o desde la galería. Gemini devuelve nombre común, nombre científico, familia, descripción y qué tan segura está (en %).
- **¿No es esta?**: junto con la especie principal vienen hasta 2 especies parecidas, con su % y cómo distinguirlas. Si elegís otra, pasa a ser la principal y se pide su ficha (si ya estaba pedida, no se vuelve a llamar a la IA).
- **Fichas según el tipo**, que salen de la misma llamada a la IA:
  - 🌱 Plantas: salud según la foto, origen, cuidados (riego, luz, temperatura) y toxicidad para personas y mascotas.
  - 🐾 Animales: peligrosidad y qué hacer si te lo cruzás, hábitat y alimentación.
- **Diagnóstico de plantas**: con una segunda foto de la parte afectada, devuelve el problema, la causa probable, el tratamiento y la urgencia. Queda guardado en la ficha.
- **Colección personal** con filtros (todas / plantas / animales / mi jardín) y las fotos originales, como lista o en un **mapa** (OpenStreetMap): cada identificación guarda dónde la hiciste si le das permiso de ubicación a la app.
- **Mi jardín**: marcás las plantas que tenés en casa y la app te recuerda regarlas con notificaciones locales. La frecuencia de riego sugerida viene en la misma llamada a la IA.
- **Cuentas de usuario** con JWT. Cada usuario ve solo lo suyo, edita su perfil, cambia la contraseña y puede borrar la cuenta con todos sus datos y fotos.

## Arquitectura

```mermaid
flowchart LR
    M["📱 App mobile<br/>Expo / React Native"] -->|"REST + JWT<br/>multipart (fotos)"| B
    B["⚙️ API<br/>NestJS"] --> DB[("PostgreSQL<br/>TypeORM")]
    B --> FS[("Fotos en disco")]
    B -->|"imagen + prompt<br/>+ JSON schema"| G["✨ Google Gemini"]
```

```
backend/    NestJS + TypeORM + Postgres + JWT + Gemini   → ver backend/README.md
mobile/     Expo + React Native                         → ver mobile/README.md
```

## Decisiones técnicas

**Costo cero garantizado por código.** La API de Gemini se usa en la capa gratuita, y el backend corta *antes* de llamarla si se acerca al límite: hay un tope diario (cuenta identificaciones, diagnósticos y cambios de especie juntos) y un tope por minuto con ventana deslizante. Los dos quedan con margen debajo de los límites reales de Google.

**Borrar no devuelve cupo.** El historial usa borrado lógico (`softDelete`) y el conteo diario incluye las filas borradas. Así no se pueden borrar identificaciones para conseguir más llamadas a la IA. Si alguien borra su cuenta, se elimina todo y quedan solo las fechas de sus llamadas recientes, sin nada que diga de quién fueron.

**Respuestas estructuradas.** A Gemini se le pasa un *JSON schema* de respuesta, así que el backend recibe siempre objetos con la forma esperada (enums para tipo, confianza, estado de salud, urgencia) en lugar de texto libre que haya que interpretar.

**Fotos privadas.** Las imágenes se guardan en disco y solo se sirven por endpoints autenticados que verifican que la foto sea del usuario. La app mobile las pide con el JWT en los headers.

**Fotos livianas.** La app achica cada foto a 1024 px de ancho antes de subirla. Eso hace la subida más rápida, baja la latencia de la IA y estira la cuota gratuita.

**Sesión resistente a cortes de red.** Si el servidor no responde, la app conserva el token y ofrece reintentar en vez de desloguear al usuario. Solo un `401` real cierra la sesión.

**Seguridad básica.** Contraseñas con bcrypt, cada dato filtrado por el usuario del token (nadie ve lo de otro), rate limiting global y más estricto en login, registro e IA, imágenes de 5 MB como máximo cuyo tipo se verifica por sus primeros bytes (no por lo que dice el cliente), cabeceras de seguridad con `helmet`, largos máximos en todos los campos, Postgres publicado solo en localhost, y el token guardado en almacenamiento cifrado del dispositivo (`expo-secure-store`).

## Correrlo en local

Requisitos: Node 20+, Docker y un emulador de Android (o Expo Go en un celular).

```bash
# 1. Backend
cd backend
cp .env.example .env        # completar GEMINI_API_KEY y JWT_SECRET
docker-compose up -d        # Postgres en el puerto 5433
npm install
npm run start:dev           # http://localhost:3002

# 2. App mobile (en otra terminal)
cd mobile
npm install
npx expo start              # y abrirla en el emulador de Android
```

La app apunta a `http://10.0.2.2:3002`, que es la dirección con la que el emulador de Android llega a tu PC. Para un celular físico, cambiá `mobile/src/config/constants.ts` por la IP local de tu PC.

Una API key gratuita de Gemini se saca en [Google AI Studio](https://aistudio.google.com/apikey).

## Tests y CI

GitHub Actions corre en cada push: lint, build y tests unitarios del backend, y chequeo de tipos de la app mobile.

```bash
cd backend && npm test
```

## Lo que aprendí

Hice este proyecto para aprender desarrollo mobile con React Native. Algunas cosas que no esperaba:

- Navegación en mobile: pestañas y stacks con Expo Router, y por qué el layout raíz tiene que ser un `Stack` para que "volver" funcione como espera el usuario.
- Cámara, galería y manejo de archivos en el dispositivo, y cómo cambian las APIs entre versiones del SDK de Expo (subir archivos con `FormData` dejó de funcionar como en la web).
- Integrar un LLM en un producto con presupuesto cero: salidas estructuradas, límites de uso y cómo evitar que se puedan saltear.

## Licencia

[MIT](LICENSE)
