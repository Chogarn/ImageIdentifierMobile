import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { IdentificationImage } from './IdentificationImage';
import { COLORS, TIPO_STYLE, TOXIC_STYLE } from '../../config/constants';
import { isToxic } from '../../services/collection';
import { formatDays } from '../../services/waterings';
import type { Identification } from '../../types';

interface Tag {
  text: string;
  background: string;
  color: string;
}

const DANGER: Record<string, Tag> = {
  inofensivo: {
    text: 'Inofensivo',
    background: COLORS.primarySoft,
    color: COLORS.primaryDark,
  },
  precaucion: {
    text: 'Precaución',
    background: TIPO_STYLE.animal.soft,
    color: TIPO_STYLE.animal.text,
  },
  peligroso: {
    text: 'Peligroso',
    background: TOXIC_STYLE.background,
    color: TOXIC_STYLE.text,
  },
};

// los datos de la tarjeta. Las identificaciones viejas pueden no tener ninguno.
function shareTags(item: Identification): Tag[] {
  const tags: Tag[] = [];
  const days = item.detalles?.planta?.cuidados?.diasRiego;
  if (days) {
    tags.push({
      text: `Riego cada ${formatDays(days)}`,
      background: COLORS.primarySoft,
      color: COLORS.primaryDark,
    });
  }
  if (isToxic(item)) {
    tags.push({
      text: 'Tóxica',
      background: TOXIC_STYLE.background,
      color: TOXIC_STYLE.text,
    });
  }
  const danger = DANGER[item.detalles?.animal?.peligrosidad?.nivel ?? ''];
  if (danger) tags.push(danger);
  return tags;
}

interface ShareSheetProps {
  item: Identification;
  onClose: () => void;
}

// vista previa de la tarjeta para compartir. Se manda como una sola imagen porque muchas
// apps descartan el texto que acompaña a una foto. No poner acá datos personales: ni apodo,
// ni notas, ni ubicación (la imagen es una captura nueva, sin el GPS de la foto).
export function ShareSheet({ item, onClose }: ShareSheetProps) {
  const cardRef = useRef<View>(null);
  // hasta que la foto se ve en pantalla no se puede capturar: saldría vacía.
  const [photoReady, setPhotoReady] = useState(!item.imageFile);
  const [sharing, setSharing] = useState(false);
  const tags = shareTags(item);

  const share = async () => {
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'jpg', quality: 0.92 });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/jpeg',
        UTI: 'public.jpeg',
        dialogTitle: `Compartir ${item.nombreComun}`,
      });
    } catch {
      Alert.alert('No pudimos compartirla', 'Probá de nuevo.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <BottomSheet
      title="Compartir"
      subtitle="No incluye tu apodo, tus notas ni la ubicación."
      onClose={onClose}
    >
      <ScrollView style={styles.scroll}>
        {/* el borde redondeado va afuera de lo que se captura: en un JPG las puntas saldrían negras. */}
        <View style={styles.frame}>
          <View ref={cardRef} collapsable={false} style={styles.card}>
            <IdentificationImage
              item={item}
              style={styles.photo}
              iconSize={64}
              onReady={() => setPhotoReady(true)}
            />
            <View style={styles.body}>
              <Text style={styles.name}>{item.nombreComun}</Text>
              <Text style={styles.detail}>
                <Text style={styles.scientific}>{item.nombreCientifico}</Text>
                {item.familia ? ` · ${item.familia}` : ''}
              </Text>
              {tags.length > 0 && (
                <View style={styles.tags}>
                  {tags.map((tag) => (
                    <View
                      key={tag.text}
                      style={[styles.tag, { backgroundColor: tag.background }]}
                    >
                      <Text style={[styles.tagText, { color: tag.color }]}>
                        {tag.text}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              <View style={styles.footer}>
                <MaterialCommunityIcons
                  name="leaf"
                  size={14}
                  color={COLORS.primary}
                />
                <Text style={styles.footerText}>
                  {item.tipo === 'planta' ? 'Identificada' : 'Identificado'} con
                  Plant Identifier
                </Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      <Button
        onPress={share}
        loading={sharing}
        disabled={!photoReady}
        style={styles.button}
      >
        Compartir imagen
      </Button>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    marginTop: 14,
    // en pantallas chicas se achica la tarjeta (con scroll) y el botón queda a la vista.
    flexGrow: 0,
    flexShrink: 1,
  },
  frame: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: COLORS.white,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
  },
  body: {
    padding: 16,
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  detail: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  scientific: {
    fontStyle: 'italic',
    color: COLORS.textSecondary,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 14,
    paddingTop: 10,
  },
  footerText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  button: {
    marginTop: 14,
  },
});
