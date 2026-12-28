import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { Image } from 'expo-image';
import {
  ApiError,
  apiClient,
  getToken,
  setToken,
  removeToken,
  setSessionExpiredHandler,
} from '../services/api';
import { clearReminders } from '../services/reminders';
import type { User, RegisterData, LoginResponse } from '../types';

// cada cuánto se renueva el token, como mucho. Dura 30 días desde la última vez.
const RENEW_EVERY_MS = 24 * 60 * 60 * 1000;

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  // hay token guardado pero el servidor no respondió: no se cierra la sesión, se ofrece reintentar.
  connectionError: boolean;
  // acaba de borrar su cuenta: el login lo confirma con un aviso.
  accountDeleted: boolean;
}

type AuthAction =
  | { type: 'SET_AUTH'; payload: { user: User; token: string } }
  | { type: 'SET_USER'; payload: User }
  | { type: 'CONNECTION_ERROR'; payload: { token: string } }
  | { type: 'LOGOUT'; accountDeleted?: boolean }
  | { type: 'SET_LOADING'; payload: boolean };

// el alta que falta confirmar. Va en memoria: la contraseña no se guarda en el teléfono.
interface PendingSignup {
  email: string;
  password: string;
}

interface AuthContextType extends AuthState {
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  // con esto cargado, la pantalla del código sabe qué cuenta confirmar.
  pendingSignup: PendingSignup | null;
  verifyEmail: (codigo: string) => Promise<void>;
  resendCode: (email: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (email: string, codigo: string, nueva: string) => Promise<void>;
  logout: () => void;
  changePassword: (actual: string, nueva: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  // después de editar el perfil, para que se vea en todas las pantallas.
  setUser: (user: User) => void;
  retryConnection: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// borra lo que quedó del usuario en el teléfono: el token, los avisos de riego (no deben
// llegarle a quien entre después) y las fotos que expo-image guardó en disco y en memoria.
async function clearSession() {
  await removeToken();
  await Promise.all([
    clearReminders().catch(() => {}),
    Image.clearDiskCache().catch(() => {}),
    Image.clearMemoryCache().catch(() => {}),
  ]);
}

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_AUTH':
      return {
        user: action.payload.user,
        token: action.payload.token,
        loading: false,
        connectionError: false,
        accountDeleted: false,
      };
    case 'SET_USER':
      return { ...state, user: action.payload };
    case 'CONNECTION_ERROR':
      return {
        user: null,
        token: action.payload.token,
        loading: false,
        connectionError: true,
        accountDeleted: false,
      };
    case 'LOGOUT':
      return {
        user: null,
        token: null,
        loading: false,
        connectionError: false,
        // no lo pisa el 401 de otro pedido que estaba en camino al borrar la cuenta.
        accountDeleted: action.accountDeleted ?? state.accountDeleted,
      };
    case 'SET_LOADING':
      return {
        ...state,
        loading: action.payload,
        connectionError: action.payload ? false : state.connectionError,
      };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, {
    user: null,
    token: null,
    loading: true,
    connectionError: false,
    accountDeleted: false,
  });

  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(
    null,
  );
  const renewedAt = useRef(0);

  const startSession = useCallback(async (data: LoginResponse) => {
    await setToken(data.access_token);
    renewedAt.current = Date.now();
    setPendingSignup(null);
    dispatch({
      type: 'SET_AUTH',
      payload: { user: data.user, token: data.access_token },
    });
  }, []);

  // cambia el token por uno nuevo y trae los datos del usuario.
  const renewSession = useCallback(
    async (jwt: string) => {
      const data = await apiClient<LoginResponse>('/auth/refresh', {
        method: 'POST',
      });
      // si mientras tanto cerró sesión o cambió la contraseña, este token ya no va.
      if ((await getToken()) === jwt) await startSession(data);
    },
    [startSession],
  );

  const restoreSession = useCallback(async (jwt: string) => {
    try {
      await renewSession(jwt);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        // sin conexión o falla del servidor: el token sigue sirviendo, no hay que borrarlo.
        dispatch({ type: 'CONNECTION_ERROR', payload: { token: jwt } });
        return;
      }
      // token vencido o inválido: la sesión terminó, igual que en logout.
      await clearSession();
      dispatch({ type: 'LOGOUT' });
    }
  }, [renewSession]);

  // token vencido en medio del uso (cualquier pantalla): misma salida que logout.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSession().finally(() => dispatch({ type: 'LOGOUT' }));
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  useEffect(() => {
    getToken().then((stored) => {
      if (stored) {
        restoreSession(stored);
      } else {
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    });
  }, [restoreSession]);

  // el celular puede dejar la app abierta por semanas sin reiniciarla: también se renueva
  // al volver a ella. Si falla no pasa nada, se intenta la próxima.
  const { token } = state;
  useEffect(() => {
    if (!token) return;
    const subscription = AppState.addEventListener('change', (status) => {
      if (
        status === 'active' &&
        Date.now() - renewedAt.current > RENEW_EVERY_MS
      ) {
        renewSession(token).catch(() => {});
      }
    });
    return () => subscription.remove();
  }, [token, renewSession]);

  const retryConnection = () => {
    if (!state.token) return;
    dispatch({ type: 'SET_LOADING', payload: true });
    restoreSession(state.token);
  };

  const login = async (email: string, password: string) => {
    try {
      const data = await apiClient<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await startSession(data);
    } catch (err) {
      // 403 = la contraseña está bien, pero falta confirmar el correo.
      if (err instanceof ApiError && err.status === 403) {
        setPendingSignup({ email, password });
      }
      throw err;
    }
  };

  // el backend cierra las demás sesiones; esta sigue con el token nuevo que devuelve.
  const changePassword = async (actual: string, nueva: string) => {
    const data = await apiClient<LoginResponse>('/auth/password', {
      method: 'POST',
      body: JSON.stringify({ actual, nueva }),
    });
    await startSession(data);
  };

  const register = async (regData: RegisterData) => {
    await apiClient('/auth/register', {
      method: 'POST',
      body: JSON.stringify(regData),
    });
    setPendingSignup({ email: regData.email, password: regData.password });
  };

  const verifyEmail = async (codigo: string) => {
    const data = await apiClient<LoginResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ ...pendingSignup, codigo }),
    });
    await startSession(data);
  };

  const resendCode = async (email: string) => {
    await apiClient('/auth/resend-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  };

  const forgotPassword = async (email: string) => {
    await apiClient('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  };

  const resetPassword = async (email: string, codigo: string, nueva: string) => {
    const data = await apiClient<LoginResponse>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, codigo, nueva }),
    });
    await startSession(data);
  };

  const logout = async () => {
    await clearSession();
    dispatch({ type: 'LOGOUT' });
  };

  const deleteAccount = async (password: string) => {
    await apiClient('/auth/delete-account', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    await clearSession();
    dispatch({ type: 'LOGOUT', accountDeleted: true });
  };

  const setUser = (user: User) => dispatch({ type: 'SET_USER', payload: user });

  return (
    <AuthContext.Provider
      value={{
        ...state,
        isAuthenticated: !!state.user,
        login,
        register,
        pendingSignup,
        verifyEmail,
        resendCode,
        forgotPassword,
        resetPassword,
        logout,
        setUser,
        changePassword,
        deleteAccount,
        retryConnection,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}
