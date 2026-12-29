import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AuthGuard } from '../components/auth/AuthGuard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Button } from '../components/ui/Button';
import { IdentificationResult } from '../components/identification/IdentificationResult';
import { AiError, isDailyLimit } from '../components/identification/AiError';
import { CameraCapture } from '../components/camera/CameraCapture';
import { pickPhoto, uploadPhoto, type PhotoSource } from '../services/photos';
import { isUnsure } from '../services/names';
import { getCurrentCoords } from '../services/location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../config/constants';
import type { Identification } from '../types';

type Source = PhotoSource;

export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  // el botón de la barra abre esta pantalla con ?source=camera para ir directo a la cámara.
  const { source: initialSource } = useLocalSearchParams<{ source?: Source }>();
  const router = useRouter();
  const launched = useRef(false);
  const [capturing, setCapturing] = useState(initialSource === 'camera');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Identification | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reset = () => {
    setImageUri(null);
    setResult(null);
    setError(null);
  };

  // abre la cámara propia de la app (tiene X para volver y acceso a la galería).
  const startCapture = () => {
    reset();
    setCapturing(true);
  };

  // devuelve false si el usuario cerró la galería sin elegir una foto.
  const pickFrom = async (source: Source): Promise<boolean> => {
    if (source === 'camera') {
      startCapture();
      return true;
    }
    reset();

    return showPicked(await pickPhoto(source));
  };

  // muestra la foto elegida (o el error); false si el usuario cerró la galería sin elegir.
  const showPicked = (picked: Awaited<ReturnType<typeof pickPhoto>>) => {
    if (!picked) return false;
    if ('error' in picked) setError(new Error(picked.error));
    else setImageUri(picked.uri);
    return true;
  };

  useEffect(() => {
    if (launched.current) return;
    launched.current = true;
    // con ?source=library: si cierra la galería sin elegir, vuelve a donde estaba.
    // (no hace falta reset(): recién se abrió la pantalla y el estado está vacío)
    if (initialSource === 'library') {
      pickPhoto('library').then((picked) => {
        if (!showPicked(picked)) router.back();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const identify = async () => {
    if (!imageUri) return;

    setLoading(true);
    setError(null);
    try {
      // dónde está el teléfono, para el mapa de la colección. La primera vez pide
      // permiso; si no lo da (o no hay GPS), se identifica igual, sin ubicación.
      const coords = await getCurrentCoords();
      const data = await uploadPhoto<Identification>(
        '/identification/identify',
        imageUri,
        coords
          ? {
              latitude: String(coords.latitude),
              longitude: String(coords.longitude),
            }
          : {},
      );
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err : new Error('Error al identificar la imagen'),
      );
    } finally {
      setLoading(false);
    }
  };

  if (capturing) {
    return (
      <AuthGuard>
        <CameraCapture
          hint="Encuadrá la planta"
          onPhoto={(uri) => {
            setImageUri(uri);
            setCapturing(false);
          }}
          // la X vuelve a donde estaba el usuario (inicio, colección, etc.).
          onCancel={() => router.back()}
        />
      </AuthGuard>
    );
  }

  // ya identificada: ficha completa con la foto que se acaba de sacar.
  if (result && imageUri) {
    return (
      <AuthGuard>
        <IdentificationResult
          item={result}
          localImageUri={imageUri}
          onItemChange={setResult}
        >
          <Button onPress={startCapture}>
            {result.tipo === 'desconocido' || isUnsure(result)
              ? 'Probar con otra foto'
              : 'Identificar otra'}
          </Button>
          <Button mode="text" onPress={() => router.back()}>
            Listo
          </Button>
        </IdentificationResult>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <View style={styles.container}>
        <ScreenHeader title="Nueva identificación" />
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 20 },
          ]}
        >
          {!imageUri && (
            <>
              <View style={styles.intro}>
                <View style={styles.introIcon}>
                  <MaterialCommunityIcons
                    name="leaf"
                    size={36}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.introTitle}>¿Qué encontraste?</Text>
                <Text style={styles.introText}>
                  Sacá una foto de cerca y con buena luz de la hoja o la
                  flor de una planta.
                </Text>
              </View>
              <View style={styles.sources}>
                <SourceButton
                  icon="camera-outline"
                  label="Tomar foto"
                  onPress={() => pickFrom('camera')}
                />
                <SourceButton
                  icon="image-outline"
                  label="Elegir de galería"
                  onPress={() => pickFrom('library')}
                />
              </View>
            </>
          )}

          {imageUri && (
            <View style={styles.previewFrame}>
              <Image
                source={{ uri: imageUri }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              {loading && (
                <View style={styles.analyzing}>
                  <ActivityIndicator color={COLORS.white} />
                  <Text style={styles.analyzingText}>Analizando la foto…</Text>
                  <Text style={styles.analyzingHint}>
                    Puede tardar unos segundos</Text>
                </View>
              )}
            </View>
          )}

          {error && <AiError error={error} />}

          {imageUri && (
            <View style={styles.actions}>
              {isDailyLimit(error) ? (
                <Button onPress={() => router.dismissTo('/collection')}>
                  Ir a mi colección
                </Button>
              ) : (
                <>
                  <Button
                    onPress={identify}
                    loading={loading}
                    disabled={loading}
                  >
                    Identificar
                  </Button>
                  <Button
                    mode="text"
                    onPress={startCapture}
                    disabled={loading}
                  >
                    Sacar otra foto
                  </Button>
                </>
              )}
              <Button
                mode="text"
                onPress={() => router.back()}
                disabled={loading}
              >
                Cancelar
              </Button>
            </View>
          )}
        </ScrollView>
      </View>
    </AuthGuard>
  );
}

interface SourceButtonProps {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
}

function SourceButton({ icon, label, onPress }: SourceButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.source, pressed && styles.sourcePressed]}
    >
      <MaterialCommunityIcons name={icon} size={30} color={COLORS.primary} />
      <Text style={styles.sourceLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 20,
    gap: 16,
  },
  intro: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  introIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  introTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  introText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  sources: {
    flexDirection: 'row',
    gap: 12,
  },
  source: {
    flex: 1,
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  sourcePressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  sourceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  previewFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
  },
  analyzing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(27, 43, 20, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  analyzingText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '600',
  },
  analyzingHint: {
    color: COLORS.white,
    fontSize: 13,
  },
  actions: {
    gap: 8,
  },
});
