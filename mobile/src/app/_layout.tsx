import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { THEME } from '../config/constants';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { ConnectionErrorScreen } from '../components/ui/ConnectionErrorScreen';

function RootLayoutNav() {
  const { isAuthenticated, loading, connectionError, retryConnection } =
    useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading || connectionError) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/login' as any);
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/' as any);
    }
  }, [isAuthenticated, loading, connectionError, segments, router]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (connectionError) {
    return <ConnectionErrorScreen onRetry={retryConnection} />;
  }

  // Stack (y no Slot): las pestañas quedan montadas debajo de la cámara, el detalle, etc.,
  // así al volver atrás se vuelve a la misma pestaña en la que estaba el usuario.
  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={THEME}>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootLayoutNav />
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
