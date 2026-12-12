# ImageIdentifier — notes for AI coding agents

Plant/animal identifier app (Gemini AI). Two parts:

- `backend/` — NestJS + TypeORM + Postgres + JWT auth + Gemini AI. Source of truth for the API.
- `mobile/` — Expo + React Native. The app itself.

There used to be a Next.js `frontend/` (a learning stepping-stone). The user removed it on 2026-12-11 because the project is meant to be mobile-only; don't re-add a web client.

Each subfolder may have its own `AGENTS.md`/`CLAUDE.md` with tool-version-specific warnings (Expo) — read those before touching code in that folder.

## Hard constraint: never let this incur real cost

This is the user's personal/learning project. **The Gemini API must never generate a bill.** `backend/src/identification/identification.service.ts` enforces two hard caps *before* calling Gemini:

- `GEMINI_DAILY_LIMIT` (default 800) — counts today's rows in the `identifications` table **plus** the `diagnoses` table (plant health check from a second photo) **plus** the `corrections` table (user picked one of the alternative species and the backend fetched its details; picking a species whose details are already cached writes no row and makes no call). One Gemini call each. Any new feature that calls Gemini must write a row that this count sees, or it bypasses the cap. There is intentionally no endpoint to delete diagnoses or corrections.
- `GEMINI_RPM_LIMIT` (default 8) — in-memory sliding window, per process.

Both sit with margin under Gemini's actual free-tier limits (`gemini-3.1-flash-lite`: ~10-15 req/min, ~1000/day as of Sept 2026 — verify current numbers if this ever needs revisiting, they can change). If asked to raise usage or add features that call Gemini more often, confirm the user is fine with the free-tier margin shrinking before loosening these.

Also in place: `JwtAuthGuard` on all controllers except `/auth` (there is no `/users` controller: `UsersModule` only exports the `User` repository; if you add user endpoints, guard them), `@nestjs/throttler` globally plus tighter per-route limits on `/auth/login`, `/auth/register`, `/identification/identify`, `/identification/:id/diagnose`, `/identification/:id/alternatives/:index`, a 5MB file-size cap + mimetype check on image uploads.

## Local dev gotchas (discovered by trial, not obvious from the code)

- **Port 5432 conflict on this dev machine**: a native Windows Postgres service (`postgresql-x64-18`) already listens on 5432. `backend/docker-compose.yml` maps the project's own Postgres container to host port **5433** instead (see `DB_PORT=5433` in `.env`). Don't "fix" this back to 5432 without checking `Get-NetTCPConnection -LocalPort 5432` first.
- **Expo SDK 57 changed two things that break the obvious/classic approach** (this is why `mobile/AGENTS.md` warns "Expo HAS CHANGED" — read the versioned docs at `docs.expo.dev/versions/v57.0.0/` before writing Expo code, don't rely on training-data patterns):
  - Uploading a picked image via `fetch`/`FormData` with the classic `{ uri, name, type }` object throws `"Unsupported FormDataPart implementation"` — Expo's SDK 57 `fetch` only accepts strings, Blobs, or `.bytes()`-capable objects. Use `expo-file-system`'s `File` class instead: `formData.append('image', new File(uri), 'foto.jpg')`. This lives in `uploadPhoto()` in `mobile/src/services/photos.ts` — reuse it for any new upload.
  - `expo-image-manipulator`'s old `manipulateAsync(uri, actions, opts)` is deprecated. The current imperative API is `ImageManipulator.manipulate(uri).resize({...})` → `.renderAsync()` → `.saveAsync({...})`. Import the **named** export `{ ImageManipulator, SaveFormat }` — importing `* as ImageManipulator` shadows the namespace with itself and `.manipulate` won't exist on it.
  - SecureStore (`expo-secure-store`) has no web implementation — it's a stub on that platform (`getValueWithKeyAsync is not a function`). This is expected; the mobile app's real targets are Android/iOS, not the Expo web preview.
- Mobile resizes images client-side before upload (`shrinkIfNeeded()` in `mobile/src/services/photos.ts`, `MAX_WIDTH = 1024`), both for Gemini cost/latency and to avoid the free-tier caps above triggering sooner than necessary. Both the gallery picker and the in-app camera go through it.
- **The in-app camera (`expo-camera`, `mobile/src/components/camera/CameraCapture.tsx`) returns a black photo on the Android emulator.** That's expected: on emulators expo-camera skips the real capture and returns a generated image the size of the screen. It works on a real phone. To test identification on the emulator, use the gallery button inside the camera. `animateShutter={false}` is on purpose (expo/expo#50904: the shutter animation can leave the window white when the CameraView unmounts right after `takePictureAsync`).
- **Root navigator is a `Stack`, not a `Slot`** (`mobile/src/app/_layout.tsx`). With `Slot`, opening `/camera` unmounted the tabs and "back" always landed on Inicio instead of the tab the user came from.
- Uploaded photos (identifications and diagnoses) are stored on disk in `backend/uploads/` (gitignored, override with `UPLOADS_DIR`) and served only through authenticated endpoints (`GET /identification/:id/image`, `GET /identification/diagnoses/:id/image`). The mobile app loads them with the JWT in the request headers (`IdentificationImage`).
- Identifications with `tipo === 'desconocido'` are saved (they count toward the Gemini cap) but hidden in the mobile UI by `useIdentifications()`.
- **Expo Go closes instantly when opening the project (native `SIGSEGV` in `libworklets`/`libhermesvm` in `adb logcat`)**: Expo Go on the emulator auto-updated and its native libs no longer match the project's JS versions. Run `npx expo install --check`, then `npx expo install --fix`, and restart Metro with `--clear`.
- **Don't start Metro with `CI=1`**: in CI mode it stops watching files, so edits (and newly created files) never reach the emulator and you keep seeing the old UI. Use plain `npx expo start` (add `--clear` if the cache looks stale). Metro can also crash on its own with a `WS_ERR_TOO_MANY_BUFFERED_PARTS` WebSocket error; just restart it.
- **Android emulator**: the AVD is `Pixel_10`; `adb` and `emulator` live under `%LOCALAPPDATA%\Android\Sdk\platform-tools` and `...\emulator` (not on PATH). The app reaches the backend at `10.0.2.2:3001`. If Expo Go's reload button shows "Failed to download remote update", force-stop Expo Go and reopen the project with `adb shell am start -a android.intent.action.VIEW -d "exp://10.0.2.2:8081"`.
- **Deleting an identification is a soft delete** (`deletedAt`, TypeORM `softDelete`) on purpose: the daily Gemini cap in `identification.service.ts` counts rows with `withDeleted: true`, so deleting history can't be used to get more Gemini calls. Keep that flag if you touch the count query.
- **`ApiError.status === 0`** (`mobile/src/services/api.ts`) means "no response from the server" (offline, backend down). `AuthContext` uses it to keep the stored token and show the retry screen instead of logging the user out; only a real 401 with a token clears the session.
- **Mi jardín reminders are local notifications only** (`expo-notifications`, `mobile/src/services/reminders.ts`): the phone schedules them, no push server. `syncReminders()` cancels every `riego-*` notification and reschedules one per garden plant each time the garden reloads, so the backend (`garden` module, `garden_plants` table) is the source of truth. In Expo Go, creating a custom Android channel fails (`NotificationsChannelsProvider` null), so `ensureChannel()` falls back to the default channel; a dev build gets the `riego` channel. Expo Go also shows a "not fully supported" toast: expected, local notifications still work. The watering interval suggestion (`cuidados.diasRiego`) comes in the same Gemini call as the identification, so the garden adds no Gemini calls.
- The Postgres container `image_identifier_db` is usually already running on this machine; check `docker ps` before `docker-compose up`.

## Who this is for

The user is new to mobile development and is using this project to learn it, not just to ship it. When explaining changes, lead with a plain-language summary before (or instead of) the technical detail, unless they ask for the technical version directly.
