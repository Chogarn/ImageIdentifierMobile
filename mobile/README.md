# Plant Identifier — Mobile

App en **Expo / React Native** para identificar plantas con la cámara. Es la parte principal del proyecto.

## Stack

Expo SDK 57 · React Native 0.86 · Expo Router (rutas por archivos) · TypeScript · expo-camera · expo-image-picker · expo-image-manipulator · expo-file-system · expo-secure-store · expo-location · expo-notifications · react-native-webview (Leaflet) · React Native Paper

## Pantallas

```
src/app/
├── (auth)/login, register     Login y registro
├── (auth)/verify-email        Código de 6 números para confirmar el correo
├── (auth)/forgot-password, reset-password   Recuperar la contraseña
├── (tabs)/
│   ├── index                  Inicio: saludo e identificaciones recientes
│   ├── health                 Salud: tus plantas y acceso a diagnosticarlas
│   ├── scan                   Botón central de cámara
│   ├── collection             Colección con filtros, como lista o mapa
│   └── profile                Perfil: editar datos, cambiar contraseña, cerrar sesión y borrar la cuenta
├── camera                     Cámara propia (o elegir de la galería)
├── identification/[id]        Ficha de una identificación
└── diagnose/[id]              Diagnóstico de una planta con una foto de cerca
```

## Cosas interesantes del código

- **`services/photos.ts`**: achica la foto a 1024 px de ancho antes de subirla, para que sea más rápido y la IA responda antes. La sube con la clase `File` de `expo-file-system`, porque en el SDK 57 el `fetch` de Expo ya no acepta el clásico objeto `{ uri, name, type }` en un `FormData`.
- **`contexts/AuthContext.tsx`**: guarda el JWT en `SecureStore`, que es almacenamiento cifrado del dispositivo. Si el servidor no responde (`ApiError.status === 0`), **no** cierra la sesión: muestra una pantalla para reintentar. Solo un 401 real borra el token.
- **`components/identification/IdentificationImage.tsx`**: las fotos están detrás de la autenticación, así que se piden con el header `Authorization`.
- **`components/map/LeafletMap.tsx`**: el mapa es Leaflet con mosaicos de OpenStreetMap dentro de una vista web, porque Google Maps (`react-native-maps`) no anda en Expo Go sin una clave propia. La app le pasa los pines con `injectJavaScript` y la página avisa los toques con `postMessage`.
- **`app/_layout.tsx`**: el navegador raíz es un `Stack`, no un `Slot`. Así, al abrir la cámara y volver, se vuelve a la pestaña de la que venías.

## Correrlo en local

Necesita el [backend](../backend) corriendo.

```bash
npm install
npx expo start
```

Después abrila en un emulador de Android o en Expo Go. La URL del backend sale de `.env.development`: `10.0.2.2:3002` es la dirección con la que el emulador de Android llega a tu PC. Para un celular físico, creá `.env.development.local` con la IP local de tu PC. El APK usa `.env.production`, que apunta al servidor publicado.

> En el emulador, la cámara devuelve una imagen negra (es una limitación del emulador). Para probar la identificación ahí, usá el botón de galería dentro de la cámara.
