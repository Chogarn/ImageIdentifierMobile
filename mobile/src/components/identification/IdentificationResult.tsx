import { useRef, useState } from 'react';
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
import {
  AnimalDetails,
  PlantAbout,
  PlantCare,
  PlantHealth,
} from './IdentificationDetails';
import { PlantTabs, TABS_HEIGHT, type PlantTab } from './PlantTabs';
import { QuickFacts } from './QuickFacts';
import { AlternativesPicker } from './AlternativesPicker';
import { NotesSheet } from './NotesSheet';
import { ShareSheet } from './ShareSheet';
import { GardenCard } from '../garden/GardenCard';
import { LocationCard } from '../map/LocationCard';
import { ExpandableText } from '../ui/ExpandableText';
import { useGarden } from '../../hooks/useGarden';
import { formatDate } from '../../hooks/useIdentifications';
import { displayName, isUnsure } from '../../services/names';
import { apiClient } from '../../services/api';
import {
  COLORS,
  FAVORITE_COLOR,
  TIPO_STYLE,
  UNSURE_STYLE,
} from '../../config/constants';
import type { Diagnosis, Identification } from '../../types';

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
  // pedir un diagnóstico y ver los anteriores (pestaña Salud).
  health?: React.ReactNode;
  // el más nuevo, para el resumen de arriba.
  latestDiagnosis?: Diagnosis;
  // eliminarla (al final de "Tu registro").
  remove?: React.ReactNode;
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
  health,
  latestDiagnosis,
  remove,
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

  const garden = useGarden();
  const plant = item.tipo === 'planta' ? item.detalles?.planta : undefined;
  const [tab, setTab] = useState<PlantTab>('cuidados');
  const scroll = useRef<ScrollView>(null);
  // dónde están las pestañas: al pasarlas se dibuja una copia fija arriba.
  const [tabsY, setTabsY] = useState(0);
  const [stuck, setStuck] = useState(false);
  // se mide en vez de usar useWindowDimensions, que en Android puede no contar las barras del sistema.
  const [viewHeight, setViewHeight] = useState(0);
  const bottomSpace = insets.bottom + 24;
  // con este alto, hasta la pestaña más corta deja subir las pestañas al borde: así no salta.
  const minBodyHeight = Math.max(
    0,
    viewHeight - insets.top - TABS_HEIGHT - bottomSpace,
  );

  const openTab = (next: PlantTab) => {
    setTab(next);
    // si ya había bajado, la pestaña nueva se lee desde el principio.
    if (stuck) scroll.current?.scrollTo({ y: tabsY - insets.top, animated: false });
  };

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

  // lo que es del usuario: notas, cuándo y dónde la encontró, y borrarla.
  const record = (
    <>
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
          {item.notas && <Text style={styles.notesText}>{item.notas}</Text>}
        </View>
      )}
      <LocationCard item={item} />
      <Text style={styles.date}>
        Identificada: {formatDate(item.createdAt) || 'hoy'}
      </Text>
      {remove && <View style={styles.block}>{remove}</View>}
    </>
  );

  const credit = (
    <Text style={styles.credit}>
      {item.fuente === 'plantnet' && (
        <>
          {item.corregida
            ? 'Especies sugeridas por '
            : 'Especie identificada con '}
          <Text
            accessibilityRole="link"
            style={styles.creditLink}
            onPress={() => Linking.openURL(PLANTNET_URL).catch(() => {})}
          >
            Pl@ntNet
          </Text>
          {'. '}
        </>
      )}
      Ficha escrita con IA: puede tener errores.
    </Text>
  );

  return (
    <>
      <ScrollView
        ref={scroll}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) =>
          setStuck(nativeEvent.contentOffset.y + insets.top > tabsY)
        }
        onLayout={({ nativeEvent }) => setViewHeight(nativeEvent.layout.height)}
        style={styles.container}
        contentContainerStyle={{ paddingBottom: bottomSpace }}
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
            {/* la app es solo de plantas: la etiqueta hace falta en lo que no lo es. */}
            {item.tipo !== 'planta' && (
              <View style={[styles.pill, { backgroundColor: tipo.soft }]}>
                <MaterialCommunityIcons
                  name={tipo.icon}
                  size={14}
                  color={tipo.text}
                />
                <Text style={[styles.pillText, { color: tipo.text }]}>
                  {tipo.label}
                </Text>
              </View>
            )}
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
              <Text style={styles.clasificacion}>
                <Text style={styles.cientifico}>{item.nombreCientifico}</Text>
                {!!item.familia && ` · Familia ${item.familia}`}
              </Text>

              {/* la key vuelve a medir el texto si se elige otra especie. */}
              <ExpandableText key={item.descripcion}>
                {item.descripcion}
              </ExpandableText>

              {onItemChange && (
                <AlternativesPicker item={item} onChange={onItemChange} />
              )}

              {plant && (
                <QuickFacts
                  detalles={plant}
                  gardenPlant={garden.byIdentification(item.id)}
                  latestDiagnosis={latestDiagnosis}
                  onOpen={openTab}
                />
              )}
            </>
          )}
        </View>

        {plant && (
          <View
            style={styles.tabs}
            onLayout={({ nativeEvent }) => setTabsY(nativeEvent.layout.y)}
          >
            <PlantTabs value={tab} onChange={openTab} />
          </View>
        )}

        <View style={[styles.body, plant && { minHeight: minBodyHeight }]}>
          {plant ? (
            <>
              {tab === 'cuidados' && (
                <>
                  <PlantCare cuidados={plant.cuidados} />
                  <GardenCard item={item} garden={garden} />
                </>
              )}
              {tab === 'salud' && (
                <>
                  <PlantHealth salud={plant.salud} />
                  {health && <View style={styles.block}>{health}</View>}
                </>
              )}
              {tab === 'planta' && (
                <>
                  <PlantAbout detalles={plant} />
                  {credit}
                </>
              )}
              {tab === 'registro' && record}
            </>
          ) : (
            // animales y plantas guardadas antes de que existieran los detalles: todo seguido.
            !isUnknown && (
              <>
                {item.detalles?.animal && (
                  <AnimalDetails detalles={item.detalles.animal} />
                )}
                {item.tipo === 'planta' && (
                  <GardenCard item={item} garden={garden} />
                )}
                {item.tipo === 'planta' && health && (
                  <View style={styles.block}>{health}</View>
                )}
                <View style={styles.block}>{record}</View>
                {credit}
              </>
            )
          )}
          {/* sin identificar no hay registro, pero se tiene que poder borrar. */}
          {isUnknown && remove}

          {children && <View style={styles.actions}>{children}</View>}
        </View>
      </ScrollView>
      {plant && stuck && (
        <View style={[styles.stuckTabs, { paddingTop: insets.top }]}>
          <PlantTabs value={tab} onChange={openTab} />
        </View>
      )}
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
    // más baja que ancha: el nombre y la descripción entran sin bajar.
    aspectRatio: 1.25,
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
  tabs: {
    marginTop: 14,
  },
  stuckTabs: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  block: {
    marginTop: 24,
  },
  date: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 12,
  },
  notes: {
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
  clasificacion: {
    fontSize: 16,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cientifico: {
    fontSize: 16,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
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
