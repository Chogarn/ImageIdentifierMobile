import * as Location from 'expo-location';

export interface Coords {
  latitude: number;
  longitude: number;
}

// cuánto esperamos al GPS antes de identificar igual, sin ubicación.
const TIMEOUT_MS = 6000;
// una posición de hace menos de 2 minutos sirve: es casi seguro el mismo lugar.
const RECENT_MS = 2 * 60 * 1000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

// dónde está el teléfono ahora, para guardarlo con la identificación.
// pide permiso solo la primera vez; sin permiso, sin GPS o si tarda, devuelve null
// y la identificación sigue igual (nunca tira error: la ubicación es un extra).
export async function getCurrentCoords(): Promise<Coords | null> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (!permission.granted) return null;

    const position =
      (await Location.getLastKnownPositionAsync({
        maxAge: RECENT_MS,
        requiredAccuracy: 200,
      })) ??
      (await withTimeout(
        Location.getCurrentPositionAsync({
          // High usa el GPS (y la red si está). Balanced solo usa Wi-Fi/antenas: si el
          // usuario no activó "Location Accuracy" de Google no devuelve nada.
          accuracy: Location.Accuracy.High,
          // sin esto Android muestra encima el aviso de Google "Location Accuracy":
          // tapa la pantalla, se come el timeout y la identificación queda sin lugar.
          mayShowUserSettingsDialog: false,
        }),
        TIMEOUT_MS,
      ));
    if (!position) return null;

    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  } catch {
    return null;
  }
}
