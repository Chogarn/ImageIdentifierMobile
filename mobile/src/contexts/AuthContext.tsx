import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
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

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  // hay token guardado pero el servidor no respondió: no se cierra la sesión, se ofrece reintentar.
  connectionError: boolean;
}

type AuthAction =
  | { type: 'SET_AUTH'; payload: { user: User; token: string } }
  | { type: 'SET_USER'; payload: User }
  | { type: 'CONNECTION_ERROR'; payload: { token: string } }
  | { type: 'LOGOUT' }
  | { type: 'SET_LOADING'; payload: boolean };

interface AuthContextType extends AuthState {
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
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
      };
    case 'SET_USER':
      return { ...state, user: action.payload };
    case 'CONNECTION_ERROR':
      return {
        user: null,
        token: action.payload.token,
        loading: false,
        connectionError: true,
      };
    case 'LOGOUT':
      return { user: null, token: null, loading: false, connectionError: false };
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
  });

  const fetchProfile = useCallback(async (jwt: string) => {
    try {
      const data = await apiClient<User>('/auth/profile', {
        headers: { Authorization: `Bearer ${jwt}` },
      });
      dispatch({ type: 'SET_AUTH', payload: { user: data, token: jwt } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        // sin conexión: el token sigue siendo válido, no hay que borrarlo.
        dispatch({ type: 'CONNECTION_ERROR', payload: { token: jwt } });
        return;
      }
      // token vencido o inválido: la sesión terminó, igual que en logout.
      await clearSession();
      dispatch({ type: 'LOGOUT' });
    }
  }, []);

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
        fetchProfile(stored);
      } else {
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    });
  }, [fetchProfile]);

  const retryConnection = () => {
    if (!state.token) return;
    dispatch({ type: 'SET_LOADING', payload: true });
    fetchProfile(state.token);
  };

  const login = async (email: string, password: string) => {
    const data = await apiClient<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await setToken(data.access_token);
    dispatch({
      type: 'SET_AUTH',
      payload: { user: data.user, token: data.access_token },
    });
  };

  const register = async (regData: RegisterData) => {
    await apiClient('/auth/register', {
      method: 'POST',
      body: JSON.stringify(regData),
    });
  };

  const logout = async () => {
    await clearSession();
    dispatch({ type: 'LOGOUT' });
  };

  const setUser = (user: User) => dispatch({ type: 'SET_USER', payload: user });

  return (
    <AuthContext.Provider
      value={{
        ...state,
        isAuthenticated: !!state.user,
        login,
        register,
        logout,
        setUser,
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
