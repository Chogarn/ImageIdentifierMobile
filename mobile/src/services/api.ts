import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../config/constants';
import type { AiLimit } from '../types';

const TOKEN_KEY = 'auth_token';

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function removeToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

// error de la API con el código HTTP; status 0 significa que no hubo respuesta (sin red, servidor apagado).
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    // solo si se acabaron las consultas a la IA de hoy.
    public readonly aiLimit?: AiLimit,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// lo registra AuthContext: cuando una petición cualquiera recibe 401, cierra la sesión
// y la app vuelve al login (sin esto el usuario quedaba "adentro" con todo fallando).
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
}

export async function apiClient<T = unknown>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const { headers: customHeaders, ...rest } = options;
  const token = await getToken();

  const headers: Record<string, string> = {
    ...customHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!(rest.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...rest,
      headers,
    });
  } catch {
    // fetch solo lanza si no hubo respuesta (sin red, servidor apagado).
    throw new ApiError(
      'No pudimos conectar con el servidor. Revisá tu conexión y reintentá.',
      0,
    );
  }

  // un 401 con token enviado significa sesión vencida. Sin token (ej: login con
  // contraseña mal) es un error normal y se muestra el mensaje del backend.
  if (response.status === 401 && token) {
    // si mientras tanto el token se renovó, el vencido era el anterior: la sesión sigue.
    if ((await getToken()) === token) {
      await removeToken();
      onSessionExpired?.();
    }
    throw new ApiError('Sesión expirada. Iniciá sesión de nuevo.', 401);
  }

  // el DELETE responde 204 sin cuerpo.
  if (response.status === 204) return undefined as T;

  let data;
  try {
    data = await response.json();
  } catch {
    // una respuesta exitosa que no es JSON (cortada, u otro servidor en ese puerto) no puede
    // pasar como si fueran datos:
    // antes devolvía null y la pantalla que lo usaba se rompía.
    if (response.ok) {
      throw new ApiError(
        'El servidor respondió algo inesperado. Reintentá en un rato.',
        0,
      );
    }
    // un error de proxy/servidor puede no ser JSON: se usa el mensaje genérico de abajo.
    data = null;
  }

  if (!response.ok) {
    // Nest devuelve `message` como array cuando falla una validación.
    const message = Array.isArray(data?.message)
      ? data.message.join('. ')
      : data?.message;
    // el límite de pedidos de Nest contesta en inglés. Los topes de la IA también son 429,
    // pero traen su propio mensaje.
    if (response.status === 429 && message?.startsWith('ThrottlerException')) {
      throw new ApiError('Demasiados intentos. Esperá un minuto y reintentá.', 429);
    }
    // estos también los arma Nest en inglés.
    if (response.status === 413) {
      throw new ApiError('La foto es muy pesada. Probá con otra.', 413);
    }
    if (message === 'Internal server error') {
      throw new ApiError('Algo falló en el servidor. Reintentá en un rato.', response.status);
    }
    throw new ApiError(
      message || 'No pudimos completar el pedido.',
      response.status,
      data?.renewsAt ? { reason: data.reason, renewsAt: data.renewsAt } : undefined,
    );
  }

  return data as T;
}
