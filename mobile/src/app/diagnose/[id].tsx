import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Button } from '../../components/ui/Button';
import { DiagnosisCard } from '../../components/identification/DiagnosisCard';
import { AiError, isDailyLimit } from '../../components/identification/AiError';
import { CameraCapture } from '../../components/camera/CameraCapture';
import { pickPhoto, uploadPhoto, type PhotoSource } from '../../services/photos';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../config/constants';
import type { Diagnosis } from '../../types';

// diagnostica una planta que ya está en la colección: ya sabemos qué planta es,
// solo hace falta una foto de cerca de la parte que se ve mal.
export default function DiagnoseScreen() {
  const insets = useSafeAreaInsets();
  const { id, nombre } = useLocalSearchParams<{ id: string; nombre?: string }>();
  const router = useRouter();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [capturing, setCapturing] = useState(false);

  const pickFrom = async (source: PhotoSource) => {
    setImageUri(null);
    setResult(null);
    setError(null);

    // la cámara propia de la app (con X para volver); la galería usa el selector del sistema.
    if (source === 'camera') {
      setCapturing(true);
      return;
    }

    const picked = await pickPhoto(source);
    if (!picked) return;
    if ('error' in picked) {
      setError(new Error(picked.error));
      return;
    }
    setImageUri(picked.uri);
  };

  const diagnose = async () => {
    if (!imageUri) return;

    setLoading(true);
    setError(null);
    try {
      const data = await uploadPhoto<Diagnosis>(
        `/identification/${id}/diagnose`,
        imageUri,
      );
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err
          : new Error('No pudimos diagnosticar la planta.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const plantName = nombre || 'tu planta';

  if (capturing) {
    return (
      <AuthGuard>
        <CameraCapture
          hint="Acercate a la parte que se ve mal"
          onPhoto={(uri) => {
            setImageUri(uri);
            setCapturing(false);
          }}
          onCancel={() => setCapturing(false)}
        />
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <View style={styles.container}>
        <ScreenHeader title="¿Qué le pasa?" />
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 20 },
          ]}
        >
          {result && imageUri ? (
            <>
              <Text style={styles.resultTitle}>Diagnóstico de {plantName}</Text>
              <DiagnosisCard diagnosis={result} localImageUri={imageUri} />
              <Text style={styles.disclaimer}>
                Orientativo: se basa solo en lo que se ve en la foto. Quedó
                guardado en la ficha de la planta.
              </Text>
              <View style={styles.actions}>
                <Button onPress={() => router.back()}>Listo</Button>
                <Button mode="text" onPress={() => pickFrom('camera')}>
                  Probar con otra foto
                </Button>
              </View>
            </>
          ) : (
            <>
              {!imageUri && (
                <>
                  <View style={styles.intro}>
                    <View style={styles.introIcon}>
                      <MaterialCommunityIcons
                        name="stethoscope"
                        size={34}
                        color={COLORS.primary}
                      />
                    </View>
                    <Text style={styles.introTitle}>
                      ¿Qué le pasa a {plantName}?
                    </Text>
                    <Text style={styles.introText}>
                      Sacá una foto de cerca de la parte que se ve mal: hojas
                      amarillas, manchas, puntas secas o bichitos.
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
                <>
                  <View style={styles.previewFrame}>
                    <Image
                      source={{ uri: imageUri }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                    />
                    {loading && (
                      <View style={styles.analyzing}>
                        <ActivityIndicator color={COLORS.white} />
                        <Text style={styles.analyzingText}>
                          Revisando la planta…
                        </Text>
                      </View>
                    )}
                  </View>
                  {error && <AiError error={error} />}
                  <View style={styles.actions}>
                    {isDailyLimit(error) ? (
                      <Button onPress={() => router.dismissTo('/collection')}>
                        Ir a mi colección
                      </Button>
                    ) : (
                      <>
                        <Button
                          onPress={diagnose}
                          loading={loading}
                          disabled={loading}
                        >
                          Diagnosticar
                        </Button>
                        <Button
                          mode="text"
                          onPress={() => {
                            setImageUri(null);
                            setError(null);
                          }}
                          disabled={loading}
                        >
                          Elegir otra foto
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
                </>
              )}
            </>
          )}

          {error && !imageUri && <AiError error={error} />}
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
    textAlign: 'center',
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
  resultTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  disclaimer: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  actions: {
    gap: 8,
  },
});
