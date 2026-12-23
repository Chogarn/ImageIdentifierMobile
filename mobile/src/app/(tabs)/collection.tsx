import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { Button } from '../../components/ui/Button';
import { IdentificationImage } from '../../components/identification/IdentificationImage';
import { SpeciesSheet } from '../../components/identification/SpeciesSheet';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { WaterBadge } from '../../components/garden/WaterBadge';
import { CollectionMap } from '../../components/map/CollectionMap';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIdentifications } from '../../hooks/useIdentifications';
import { useGarden } from '../../hooks/useGarden';
import { daysUntilWatering } from '../../services/reminders';
import {
  groupBySpecies,
  groupTitle,
  isToxic,
  searchItems,
  sortGroupsByTitle,
  sortItems,
  type SortOrder,
  type SpeciesGroup,
} from '../../services/collection';
import {
  COLORS,
  FAVORITE_COLOR,
  TIPO_STYLE,
  TOXIC_STYLE,
} from '../../config/constants';
import type { Identification } from '../../types';

type Filter =
  | 'todas'
  | 'favoritas'
  | 'planta'
  | 'animal'
  | 'jardin'
  | 'toxicas';
type ViewMode = 'lista' | 'mapa';

const VIEWS: {
  value: ViewMode;
  icon: 'view-grid-outline' | 'map-outline';
  label: string;
}[] = [
  { value: 'lista', icon: 'view-grid-outline', label: 'Ver como lista' },
  { value: 'mapa', icon: 'map-outline', label: 'Ver en el mapa' },
];

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'favoritas', label: 'Favoritas' },
  { value: 'planta', label: 'Plantas' },
  { value: 'animal', label: 'Animales' },
  { value: 'jardin', label: 'Mi jardín' },
  { value: 'toxicas', label: 'Tóxicas' },
];

const ORDER_LABEL: Record<SortOrder, string> = {
  nuevas: 'Más nuevas',
  viejas: 'Más viejas',
  nombre: 'Nombre A-Z',
};
const ORDERS = Object.keys(ORDER_LABEL) as SortOrder[];

const PADDING = 20;
const GAP = 12;

const EMPTY_TEXT: Record<Filter, string> = {
  todas: 'Tocá el botón de la cámara para hacer tu primera identificación.',
  favoritas:
    'Abrí una planta o un animal y tocá el corazón para tenerlo siempre a mano.',
  planta: 'Todavía no identificaste ninguna planta.',
  animal: 'Todavía no identificaste ningún animal.',
  jardin:
    'Abrí una planta de tu colección y tocá "Agregar a mi jardín" para que te avisemos cuándo regarla.',
  toxicas: 'Ninguna de tus plantas figura como tóxica.',
};

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

function isFilter(value: unknown): value is Filter {
  return FILTERS.some((f) => f.value === value);
}

export default function CollectionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // ancho fijo: así la última tarjeta (si quedan impares) no se estira.
  const { width } = useWindowDimensions();
  const cardWidth = (width - PADDING * 2 - GAP) / 2;
  // el filtro vive en la URL (?tipo=planta): así el inicio puede abrir la colección ya
  // filtrada, aunque la pestaña esté abierta con otro filtro.
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  const filter: Filter = isFilter(tipo) ? tipo : 'todas';
  // los últimos filtros no entran en pantalla: se corre la fila para que se vea el elegido.
  const filtersRef = useRef<ScrollView>(null);
  const filterAtEnd = filter === 'jardin' || filter === 'toxicas';
  const revealFilter = useCallback(() => {
    if (filterAtEnd) filtersRef.current?.scrollToEnd();
    else filtersRef.current?.scrollTo({ x: 0 });
  }, [filterAtEnd]);
  useEffect(revealFilter, [revealFilter]);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<SortOrder>('nuevas');
  const [sorting, setSorting] = useState(false);
  const [openGroup, setOpenGroup] = useState<SpeciesGroup | null>(null);
  // grilla de tarjetas o mapa con un pin por identificación (respeta filtro y búsqueda).
  const [view, setView] = useState<ViewMode>('lista');
  const { items, loading, refreshing, error, refresh, retry } =
    useIdentifications();
  const garden = useGarden();

  const daysLeft = (item: Identification) => {
    const plant = garden.byIdentification(item.id);
    return plant ? daysUntilWatering(plant) : Infinity;
  };

  const inFilter = items.filter((item) => {
    if (filter === 'todas') return true;
    if (filter === 'favoritas') return !!item.favorita;
    if (filter === 'jardin') return !!garden.byIdentification(item.id);
    if (filter === 'toxicas') return isToxic(item);
    return item.tipo === filter;
  });
  const found = searchItems(inFilter, query);
  const visible =
    filter === 'jardin'
      ? // primero las que ya toca regar.
        [...found].sort((a, b) => daysLeft(a) - daysLeft(b))
      : sortItems(found, order);
  // en "Mi jardín" y "Favoritas" no se agrupa: dos plantas iguales son dos macetas,
  // cada una con su riego y su apodo.
  const ungrouped = filter === 'jardin' || filter === 'favoritas';
  const unsorted: SpeciesGroup[] = ungrouped
    ? visible.map((item) => ({ key: item.id, items: [item] }))
    : groupBySpecies(visible);
  // "Mi jardín" tiene su propio orden, por riego.
  const groups =
    order === 'nombre' && filter !== 'jardin'
      ? sortGroupsByTitle(unsorted)
      : unsorted;

  // la búsqueda no encontró nada (distinto de un filtro que está vacío).
  const searching = query.trim() !== '' && inFilter.length > 0;

  const openItem = (id: string) => {
    setOpenGroup(null);
    router.push({ pathname: '/identification/[id]', params: { id } });
  };

  const refreshAll = async () => {
    await Promise.all([refresh(), garden.reload()]);
  };

  return (
    <AuthGuard>
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Tu colección</Text>
          <View style={styles.toggle}>
            {VIEWS.map((v) => {
              const active = v.value === view;
              return (
                <Pressable
                  key={v.value}
                  accessibilityRole="button"
                  accessibilityLabel={v.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => setView(v.value)}
                  style={[styles.toggleItem, active && styles.toggleActive]}
                >
                  <MaterialCommunityIcons
                    name={v.icon}
                    size={18}
                    color={active ? COLORS.white : COLORS.textSecondary}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.search}>
          <MaterialCommunityIcons
            name="magnify"
            size={20}
            color={COLORS.textSecondary}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar por nombre"
            placeholderTextColor={COLORS.textSecondary}
            accessibilityLabel="Buscar por nombre"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Borrar búsqueda"
              onPress={() => setQuery('')}
              hitSlop={10}
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={18}
                color={COLORS.textSecondary}
              />
            </Pressable>
          )}
        </View>

        <ScrollView
          ref={filtersRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={revealFilter}
          keyboardShouldPersistTaps="handled"
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
        >
          {FILTERS.map((f) => {
            const active = f.value === filter;
            return (
              <Pressable
                key={f.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => router.setParams({ tipo: f.value })}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!loading && view === 'lista' && visible.length > 0 && (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              {filter === 'jardin'
                ? count(visible.length, 'planta')
                : filter === 'favoritas'
                  ? count(visible.length, 'favorita')
                  : `${count(groups.length, 'especie')} · ${count(visible.length, 'foto')}`}
            </Text>
            {filter !== 'jardin' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ordenar: ${ORDER_LABEL[order]}`}
                onPress={() => setSorting(true)}
                hitSlop={10}
                style={styles.sortButton}
              >
                <Text style={styles.sortText}>{ORDER_LABEL[order]}</Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={18}
                  color={COLORS.primary}
                />
              </Pressable>
            )}
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : view === 'mapa' && visible.length > 0 ? (
          <CollectionMap
            items={visible}
            onOpen={openItem}
          />
        ) : (
          // la lista se dibuja siempre (también vacía) para que funcione el pull-to-refresh.
          <FlatList
            data={groups}
            keyExtractor={(group) => group.key}
            keyboardShouldPersistTaps="handled"
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={
              visible.length === 0 ? styles.emptyList : styles.grid
            }
            refreshing={refreshing}
            onRefresh={refreshAll}
            ListEmptyComponent={
              <View style={styles.center}>
                {error ? (
                  <>
                    <Text style={styles.emptyTitle}>{error}</Text>
                    <Button mode="outlined" onPress={retry}>
                      Reintentar
                    </Button>
                  </>
                ) : (
                  <>
                    <Text style={styles.emptyTitle}>
                      {searching ? 'Sin resultados' : 'Nada por acá todavía'}
                    </Text>
                    <Text style={styles.emptyText}>
                      {searching
                        ? `No encontramos “${query.trim()}”. Probá con otro nombre o con el filtro Todas.`
                        : EMPTY_TEXT[filter]}
                    </Text>
                  </>
                )}
              </View>
            }
            renderItem={({ item: group }) => {
              const [item] = group.items;
              const total = group.items.length;
              // de las que están en el jardín, la que toca regar antes.
              const plant = garden.byIdentification(
                [...group.items].sort((a, b) => daysLeft(a) - daysLeft(b))[0]
                  .id,
              );
              const toxic = group.items.some(isToxic);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    total > 1
                      ? `${groupTitle(group)}, ${total} fotos`
                      : `${groupTitle(group)}${item.favorita ? ', favorita' : ''}`
                  }
                  onPress={() =>
                    total > 1 ? setOpenGroup(group) : openItem(item.id)
                  }
                  style={({ pressed }) => [
                    styles.card,
                    { width: cardWidth },
                    pressed && styles.cardPressed,
                  ]}
                >
                  <IdentificationImage
                    item={item}
                    style={styles.cardImage}
                    iconSize={36}
                  />
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {groupTitle(group)}
                    </Text>
                    <Text style={styles.cardSubtitle} numberOfLines={1}>
                      {item.nombreCientifico}
                    </Text>
                    {(toxic || plant) && (
                      <View style={styles.cardBadges}>
                        {toxic && (
                          <View style={styles.toxic}>
                            <Text style={styles.toxicText}>Tóxica</Text>
                          </View>
                        )}
                        {plant && <WaterBadge plant={plant} compact />}
                      </View>
                    )}
                  </View>
                  {total > 1 ? (
                    <View
                      style={[
                        styles.count,
                        { backgroundColor: TIPO_STYLE[item.tipo].text },
                      ]}
                    >
                      <Text style={styles.countText}>×{total}</Text>
                    </View>
                  ) : item.favorita ? (
                    <View style={styles.heart}>
                      <MaterialCommunityIcons
                        name="heart"
                        size={15}
                        color={FAVORITE_COLOR}
                      />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.typeDot,
                        { backgroundColor: TIPO_STYLE[item.tipo].strong },
                      ]}
                    />
                  )}
                </Pressable>
              );
            }}
          />
        )}

        {openGroup && (
          <SpeciesSheet
            group={openGroup}
            gardenPlant={garden.byIdentification}
            onOpen={openItem}
            onClose={() => setOpenGroup(null)}
          />
        )}

        {sorting && (
          <BottomSheet title="Ordenar" onClose={() => setSorting(false)}>
            {ORDERS.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: value === order }}
                onPress={() => {
                  setOrder(value);
                  setSorting(false);
                }}
                style={styles.sortOption}
              >
                <Text style={styles.sortOptionText}>{ORDER_LABEL[value]}</Text>
                {value === order && (
                  <MaterialCommunityIcons
                    name="check"
                    size={20}
                    color={COLORS.primary}
                  />
                )}
              </Pressable>
            ))}
          </BottomSheet>
        )}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 999,
    padding: 3,
  },
  toggleItem: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  toggleActive: {
    backgroundColor: COLORS.primary,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceMuted,
  },
  searchInput: {
    flex: 1,
    height: 44,
    padding: 0,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  // sin flexGrow: 0 la fila de filtros ocuparía media pantalla.
  filters: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filtersContent: {
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
  summaryText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  sortText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  sortOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
  },
  sortOptionText: {
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceMuted,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.white,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  emptyList: {
    flexGrow: 1,
  },
  grid: {
    padding: PADDING,
    paddingTop: 8,
    gap: GAP,
  },
  gridRow: {
    gap: GAP,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardImage: {
    width: '100%',
    aspectRatio: 1,
  },
  cardBody: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  cardBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  toxic: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: TOXIC_STYLE.background,
  },
  toxicText: {
    fontSize: 11,
    fontWeight: '600',
    color: TOXIC_STYLE.text,
  },
  count: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  cardSubtitle: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  typeDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
});
