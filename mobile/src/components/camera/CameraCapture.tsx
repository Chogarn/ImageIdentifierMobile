import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from '../ui/Button';
import { pickPhoto, preparePhoto } from '../../services/photos';
import { hasFewLeft, remainingText, renewalTime } from '../../services/aiUsage';
import { useAiUsage } from '../../hooks/useAiUsage';
import { COLORS, NOTICE_STYLE } from '../../config/constants';

interface CameraCaptureProps {
  // texto de ayuda arriba (ej: "Encuadrá la planta").
  hint: string;
  // foto lista (ya achicada), sacada con la cámara o elegida de la galería.
  onPhoto: (uri: string) => void;
  // el usuario tocó la X.
  onCancel: () => void;
}

// cámara propia a pantalla completa. Reemplaza a la cámara del sistema porque esa no
// tiene un botón visible para volver. Solo se monta mientras se está sacando la foto
// (expo-camera admite una sola vista previa activa a la vez).
export function CameraCapture({ hint, onPhoto, onCancel }: CameraCaptureProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aiUsage = useAiUsage();

  const takePicture = async () => {
    if (!cameraRef.current || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      // en el emulador de Android expo-camera no captura de verdad: devuelve una imagen
      // generada (negra). En un teléfono real saca la foto normal.
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      onPhoto(await preparePhoto(photo));
    } catch {
      setError('No pudimos sacar la foto. Probá de nuevo.');
      setBusy(false);
    }
  };

  const openGallery = async () => {
    const picked = await pickPhoto('library');
    if (!picked) return;
    if ('error' in picked) {
      setError(picked.error);
      return;
    }
    onPhoto(picked.uri);
  };

  const closeButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      onPress={onCancel}
      hitSlop={8}
      style={[styles.close, { top: insets.top + 12 }]}
    >
      <MaterialCommunityIcons name="close" size={26} color={COLORS.white} />
    </Pressable>
  );

  // todavía cargando el estado del permiso.
  if (!permission) {
    return <View style={styles.container}>{closeButton}</View>;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.permission]}>
        {closeButton}
        <MaterialCommunityIcons
          name="camera-off-outline"
          size={48}
          color={COLORS.white}
        />
        <Text style={styles.permissionTitle}>
          Necesitamos permiso para usar la cámara
        </Text>
        {permission.canAskAgain ? (
          <Button onPress={requestPermission}>Dar permiso</Button>
        ) : (
          <Text style={styles.permissionText}>
            Activalo desde los ajustes del teléfono, o elegí una foto de la
            galería.
          </Text>
        )}
        <Button mode="text" onPress={openGallery} style={styles.lightButton}>
          Elegir de galería
        </Button>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        // sin animación del disparador: en Android puede dejar la pantalla en blanco
        // si la cámara se desmonta justo después de sacar la foto (expo/expo#50904).
        animateShutter={false}
        onCameraReady={() => setReady(true)}
      />

      {closeButton}
      <View style={[styles.hint, { top: insets.top + 16 }]}>
        <Text style={styles.hintText}>{hint}</Text>
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom + 28 }]}>
        {error && <Text style={styles.error}>{error}</Text>}
        {aiUsage && hasFewLeft(aiUsage) && (
          <Text style={styles.usage}>
            {remainingText(aiUsage)}
            {aiUsage.remaining === 0 &&
              `. Se renuevan ${renewalTime(aiUsage.renewsAt)}`}
          </Text>
        )}
        <View style={styles.controlsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Elegir de galería"
            onPress={openGallery}
            style={styles.sideButton}
          >
            <MaterialCommunityIcons
              name="image-outline"
              size={26}
              color={COLORS.white}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sacar foto"
            onPress={takePicture}
            disabled={!ready || busy}
            style={({ pressed }) => [
              styles.shutter,
              pressed && styles.shutterPressed,
            ]}
          >
            {busy ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <View style={styles.shutterInner} />
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Girar cámara"
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={styles.sideButton}
          >
            <MaterialCommunityIcons
              name="camera-flip-outline"
              size={26}
              color={COLORS.white}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  close: {
    position: 'absolute',
    left: 16,
    zIndex: 2,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    position: 'absolute',
    left: 72,
    right: 72,
    alignItems: 'center',
  },
  hintText: {
    color: COLORS.white,
    fontSize: 13,
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    gap: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPressed: {
    opacity: 0.7,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.white,
  },
  error: {
    color: COLORS.white,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  usage: {
    alignSelf: 'center',
    marginHorizontal: 24,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    overflow: 'hidden',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: NOTICE_STYLE.background,
    color: NOTICE_STYLE.text,
  },
  permission: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  permissionTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionText: {
    color: COLORS.white,
    fontSize: 14,
    textAlign: 'center',
  },
  lightButton: {
    backgroundColor: COLORS.white,
  },
});
