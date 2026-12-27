import { useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { IdentificationImage } from './IdentificationImage';
import { IdentificationDetails } from './IdentificationDetails';
import { AlternativesPicker } from './AlternativesPicker';
import { NotesSheet } from './NotesSheet';
import { ShareSheet } from './ShareSheet';
import { GardenCard } from '../garden/GardenCard';
import { LocationCard } from '../map/LocationCard';
import { formatDate } from '../../hooks/useIdentifications';
import { displayName, isUnsure } from '../../services/names';
import { apiClient } from '../../services/api';
import {
  COLORS,
  FAVORITE_COLOR,
  TIPO_STYLE,
  UNSURE_STYLE,
} from '../../config/constants';
import type { Identification } from '../../types';

const PLANTNET_URL = 'https://my.plantnet.org/';

const CONFIANZA_LABEL = {
  alto: 'Confianza alta',
  medio: 'Confianza media',
  bajo: 'Confianza baja',
} as const;

interface IdentificationResultProps {
  item: Identification;
  // foto recién sacada (todavía en el teléfono); si no hay, se pide al backend.
  localImageUri?: string;
  // botones de acción debajo de la ficha.
  children?: React.ReactNode;
  // si está, se puede editar ("¿No es esta?", apodo, notas y favorita) y se llama con lo nuevo.
  onItemChange?: (item: Identification) => void;
}

// texto de la etiqueta de confianza: "Elegida por vos", o alta/media/baja.
// El % no se muestra: Pl@ntNet da números bajos aunque acierte.
function confidenceLabel(item: Identification): string {
  if (item.corregida) return 'Elegida por vos';
  return CONFIANZA_LABEL[item.nivelConfianza] ?? item.nivelConfianza;
}

// pantalla completa de una identificación: foto grande arriba y la ficha en una hoja debajo.
export function IdentificationResult({
  item,
  localImageUri,
  children,
  onItemChange,
}: IdentificationResultProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [editingNotes, setEditingNotes] = useState(false);
  const [sharing, setSharing] = useState(false);
  const tipo = TIPO_STYLE[item.tipo] ?? TIPO_STYLE.desconocido;
  const isUnknown = item.tipo === 'desconocido';
  const unsure = isUnsure(item);
  const confidenceColor = unsure ? UNSURE_STYLE.text : COLORS.primaryDark;
  // lo que el usuario acaba de tocar, mientras se guarda: el corazón cambia al instante y,
  // si falla, vuelve a lo que está guardado.
  const [pendingFavorite, setPendingFavorite] = useState<boolean | null>(null);
  const favorite = pendingFavorite ?? !!item.favorita;

  const toggleFavorite = async () => {
    setPendingFavorite(!favorite);
    try {
      onItemChange?.(
        await apiClient<Identification>(`/identification/${item.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ favorita: !favorite }),
        }),
      );
    } catch (err) {
      Alert.alert(
        'No pudimos guardarlo',
        err instanceof Error ? err.message : 'Probá de nuevo.',
      );
    } finally {
      setPendingFavorite(null);
    }
  };

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <View style={styles.hero}>
          {localImageUri ? (
            <Image
              source={{ uri: localImageUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : (
            <IdentificationImage
              item={item}
              style={StyleSheet.absoluteFill}
              iconSize={72}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={() => router.back()}
            style={[styles.heroButton, styles.back, { top: insets.top + 8 }]}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color={COLORS.textPrimary}
            />
          </Pressable>
          {!isUnknown && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartir"
              onPress={() => setSharing(true)}
              hitSlop={4}
              style={[
                styles.heroButton,
                // al lado del corazón, si está.
                onItemChange ? styles.share : styles.favorite,
                { top: insets.top + 8 },
              ]}
            >
              <MaterialCommunityIcons
                name="share-variant-outline"
                size={20}
                color={COLORS.textPrimary}
              />
            </Pressable>
          )}
          {onItemChange && !isUnknown && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Favorita"
              accessibilityState={{ selected: favorite }}
              onPress={toggleFavorite}
              disabled={pendingFavorite !== null}
              hitSlop={4}
              style={[
                styles.heroButton,
                styles.favorite,
                { top: insets.top + 8 },
              ]}
            >
              <MaterialCommunityIcons
                name={favorite ? 'heart' : 'heart-outline'}
                size={22}
                color={favorite ? FAVORITE_COLOR : COLORS.textPrimary}
              />
            </Pressable>
          )}
        </View>

        <View style={styles.sheet}>
          <View style={styles.pills}>
            <View style={[styles.pill, { backgroundColor: tipo.soft }]}>
              <MaterialCommunityIcons name={tipo.icon} size={14} color={tipo.text} />
              <Text style={[styles.pillText, { color: tipo.text }]}>
                {tipo.label}
              </Text>
            </View>
            {!isUnknown && (
              <View
                style={[
                  styles.pill,
                  styles.confidencePill,
                  unsure && { backgroundColor: UNSURE_STYLE.background },
                ]}
              >
                <MaterialCommunityIcons
                  name={
                    item.corregida
                      ? 'account-check-outline'
                      : item.nivelConfianza === 'alto'
                        ? 'check-decagram-outline'
                        : 'help-circle-outline'
                  }
                  size={14}
                  color={confidenceColor}
                />
                <Text style={[styles.pillText, { color: confidenceColor }]}>
                  {confidenceLabel(item)}
                </Text>
              </View>
            )}
          </View>

          {isUnknown ? (
            <>
              <Text style={styles.nombre}>No encontramos una planta</Text>
              <Text style={styles.descripcion}>
                Por ahora la app reconoce solo plantas. Probá con una foto más
                cercana de la hoja o la flor, con buena luz.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.nameRow}>
                <Text style={[styles.nombre, styles.name]}>
                  {unsure && !item.apodo && 'Podría ser '}
                  {displayName(item)}
                </Text>
                {onItemChange && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Editar apodo y notas"
                    onPress={() => setEditingNotes(true)}
                    hitSlop={12}
                    style={styles.editName}
                  >
                    <MaterialCommunityIcons
                      name="pencil-outline"
                      size={22}
                      color={COLORS.primary}
                    />
                  </Pressable>
                )}
              </View>
              {item.apodo && (
                <Text style={styles.especie}>{item.nombreComun}</Text>
              )}
              <Text style={styles.cientifico}>{item.nombreCientifico}</Text>

              {onItemChange && (
                <AlternativesPicker item={item} onChange={onItemChange} />
              )}

              {onItemChange && (
                <View style={styles.notes}>
                  <View style={styles.notesHeader}>
                    <Text style={styles.notesTitle}>Mis notas</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setEditingNotes(true)}
                      hitSlop={12}
                    >
                      <Text style={styles.notesLink}>
                        {item.notas ? 'Editar' : 'Agregar una nota'}
                      </Text>
                    </Pressable>
                  </View>
                  {item.notas && (
                    <Text style={styles.notesText}>{item.notas}</Text>
                  )}
                </View>
              )}

              {item.tipo === 'planta' && <GardenCard item={item} />}

              <LocationCard item={item} />

              <View style={styles.facts}>
                <View style={styles.fact}>
                  <Text style={styles.factLabel}>Familia</Text>
                  <Text style={styles.factValue}>{item.familia}</Text>
                </View>
                <View style={styles.fact}>
                  <Text style={styles.factLabel}>Fecha</Text>
                  <Text style={styles.factValue}>
                    {formatDate(item.createdAt) || 'Hoy'}
                  </Text>
                </View>
              </View>

              <Text style={styles.descripcion}>{item.descripcion}</Text>

              <IdentificationDetails item={item} />

              <Text style={styles.credit}>
                {item.fuente === 'plantnet' && (
                  <>
                    {item.corregida
                      ? 'Especies sugeridas por '
                      : 'Especie identificada con '}
                    <Text
                      accessibilityRole="link"
                      style={styles.creditLink}
                      onPress={() =>
                        Linking.openURL(PLANTNET_URL).catch(() => {})
                      }
                    >
                      Pl@ntNet
                    </Text>
                    {'. '}
                  </>
                )}
                Ficha escrita con IA: puede tener errores.
              </Text>
            </>
          )}

          {children && <View style={styles.actions}>{children}</View>}
        </View>
      </ScrollView>
      {/* fuera del ScrollView: adentro, con el teclado abierto, el primer toque solo lo cerraba. */}
      {sharing && <ShareSheet item={item} onClose={() => setSharing(false)} />}
      {editingNotes && onItemChange && (
        <NotesSheet
          item={item}
          onClose={() => setEditingNotes(false)}
          onSaved={onItemChange}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  hero: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: COLORS.surfaceMuted,
  },
  back: {
    left: 16,
  },
  favorite: {
    right: 16,
  },
  share: {
    right: 66,
  },
  heroButton: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  sheet: {
    marginTop: -24,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  confidencePill: {
    backgroundColor: COLORS.primarySoft,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  nombre: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  name: {
    flex: 1,
  },
  editName: {
    marginTop: 8,
  },
  especie: {
    fontSize: 16,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  notes: {
    marginTop: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    gap: 6,
  },
  notesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notesTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  notesLink: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  notesText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  cientifico: {
    fontSize: 16,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  facts: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  fact: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  factLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  factValue: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  descripcion: {
    fontSize: 15,
    lineHeight: 23,
    color: COLORS.textPrimary,
    marginTop: 16,
  },
  credit: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textSecondary,
    marginTop: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  creditLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
  actions: {
    marginTop: 24,
    gap: 8,
  },
});
