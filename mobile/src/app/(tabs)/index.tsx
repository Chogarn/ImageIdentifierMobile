import { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { ActivityIndicator, Snackbar, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { IdentificationImage } from '../../components/identification/IdentificationImage';
import { WaterBadge } from '../../components/garden/WaterBadge';
import {
  formatRelativeDate,
  useIdentifications,
} from '../../hooks/useIdentifications';
import { useGarden } from '../../hooks/useGarden';
import { groupBySpecies, isToxic } from '../../services/collection';
import { daysUntilWatering, isDue } from '../../services/reminders';
import { displayName } from '../../services/names';
import {
  COLORS,
  TIPO_STYLE,
  TOXIC_STYLE,
  WATER_STYLE,
} from '../../config/constants';
import type { GardenPlant } from '../../types';

const RECENT_COUNT = 8;
const WATER_TEXT = '#854F0B';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

// la última que se marcó como regada y el riego que se anotó, para poder deshacerlo.
interface Watered {
  plant: GardenPlant;
  wateringId: string;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, loading, refreshing, error, refresh, retry } =
    useIdentifications();

  const garden = useGarden();
  const [wateringId, setWateringId] = useState<string | null>(null);
  const [watered, setWatered] = useState<Watered | null>(null);

  // devuelve lo que devuelva save, o undefined si falló.
  const saveWatering = async <T,>(plant: GardenPlant, save: () => Promise<T>) => {
    setWateringId(plant.id);
    try {
      return await save();
    } catch (err) {
      Alert.alert(
        'No pudimos guardarlo',
        err instanceof Error ? err.message : 'Probá de nuevo.',
      );
      return undefined;
    } finally {
      setWateringId(null);
    }
  };

  const water = async (plant: GardenPlant) => {
    const newId = await saveWatering(plant, () => garden.water(plant.id));
    if (newId) setWatered({ plant, wateringId: newId });
  };

  const undoWater = ({ plant, wateringId: id }: Watered) =>
    saveWatering(plant, () => garden.removeWatering(plant.id, id));

  const recent = items.slice(0, RECENT_COUNT);
  const toWater = garden.plants.filter(isDue).length;
  // las que toca regar primero van adelante.
  const gardenPlants = [...garden.plants].sort(
    (a, b) => daysUntilWatering(a) - daysUntilWatering(b),
  );
  const stats = [
    {
      label: 'Plantas',
      count: items.filter((item) => item.tipo === 'planta').length,
      loading,
      icon: TIPO_STYLE.planta.icon,
      background: TIPO_STYLE.planta.soft,
      color: TIPO_STYLE.planta.text,
      href: '/collection?tipo=todas',
    },
    {
      label: 'En mi jardín',
      count: garden.plants.length,
      loading: garden.loading,
      icon: 'watering-can-outline',
      background: WATER_STYLE.background,
      color: WATER_STYLE.text,
      href: '/collection?tipo=jardin',
    },
  ] as const;
  // una por especie (la más nueva).
  const toxic = groupBySpecies(items.filter(isToxic)).map((g) => g.items[0]);

  const openIdentification = (id: string) =>
    router.push({ pathname: '/identification/[id]', params: { id } });

  const refreshAll = async () => {
    await Promise.all([refresh(), garden.reload()]);
  };

  return (
    <AuthGuard>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshAll}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting()}</Text>
            <Text style={styles.name}>Hola, {user?.nombre}</Text>
          </View>
        </View>

        <View style={styles.stats}>
          {stats.map((stat) => (
            <Pressable
              key={stat.label}
              accessibilityRole="button"
              accessibilityLabel={`${stat.label}: ${stat.count}`}
              onPress={() => router.push(stat.href)}
              style={({ pressed }) => [
                styles.stat,
                { backgroundColor: stat.background },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={stat.icon}
                size={20}
                color={stat.color}
              />
              <Text style={[styles.statCount, { color: stat.color }]}>
                {stat.loading ? '–' : stat.count}
              </Text>
              <Text
                style={[styles.statLabel, { color: stat.color }]}
                numberOfLines={1}
              >
                {stat.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {!loading && toxic.length > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              toxic.length === 1
                ? openIdentification(toxic[0].id)
                : router.push('/collection?tipo=toxicas')
            }
            style={({ pressed }) => [styles.toxic, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons
              name="alert-outline"
              size={22}
              color={TOXIC_STYLE.text}
            />
            <View style={styles.toxicBody}>
              <Text style={styles.toxicTitle}>
                {toxic.length === 1
                  ? 'Tenés 1 planta tóxica'
                  : `Tenés ${toxic.length} plantas tóxicas`}
              </Text>
              <Text style={styles.toxicText} numberOfLines={1}>
                {toxic.map((item) => item.nombreComun).join(' · ')}
              </Text>
            </View>
            <Text style={styles.toxicLink}>Ver por qué</Text>
          </Pressable>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Mi jardín</Text>
          {gardenPlants.length > 0 && (
            <Pressable
              onPress={() => router.push('/collection?tipo=jardin')}
              hitSlop={8}
            >
              <Text style={styles.sectionLink}>Ver jardín</Text>
            </Pressable>
          )}
        </View>
        {toWater > 0 && (
          <Text style={styles.sectionHint}>
            Hoy toca regar {toWater} {toWater === 1 ? 'planta' : 'plantas'}
          </Text>
        )}

        {garden.loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : gardenPlants.length === 0 ? (
          <View style={styles.gardenEmpty}>
            <MaterialCommunityIcons
              name="watering-can-outline"
              size={22}
              color={COLORS.primary}
            />
            <Text style={styles.gardenEmptyText}>
              Abrí una planta de tu colección y tocá “Agregar a mi jardín” para
              que te avise cuándo regarla.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {gardenPlants.map((plant) => {
              // GET /garden no trae la foto: se busca en la colección.
              const item = items.find((i) => i.id === plant.identificationId);
              const named = plant.identification ?? item;
              const name = named ? displayName(named) : 'Tu planta';
              return (
                <Pressable
                  key={plant.id}
                  accessibilityRole="button"
                  onPress={() => openIdentification(plant.identificationId)}
                  style={({ pressed }) => [
                    styles.gardenCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <IdentificationImage
                    item={{
                      id: plant.identificationId,
                      tipo: 'planta',
                      imageFile: item?.imageFile,
                    }}
                    style={styles.gardenThumb}
                    iconSize={24}
                  />
                  <Text style={styles.gardenName} numberOfLines={1}>
                    {name}
                  </Text>
                  <WaterBadge plant={plant} compact />
                  {isDue(plant) && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Ya regué ${name}`}
                      onPress={() => water(plant)}
                      disabled={wateringId !== null}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.waterButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      {wateringId === plant.id ? (
                        <ActivityIndicator size={16} color={COLORS.white} />
                      ) : (
                        <Text style={styles.waterButtonText}>Ya la regué</Text>
                      )}
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={[styles.sectionHeader, styles.sectionSpaced]}>
          <Text style={styles.sectionTitle}>Recientes</Text>
          {items.length > 0 && (
            <Pressable onPress={() => router.push('/collection')} hitSlop={8}>
              <Text style={styles.sectionLink}>Ver todo</Text>
            </Pressable>
          )}
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : error ? (
          <Pressable onPress={retry} style={styles.empty}>
            <Text style={styles.emptyTitle}>{error}</Text>
            <Text style={styles.sectionLink}>Reintentar</Text>
          </Pressable>
        ) : recent.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Tu colección está vacía</Text>
            <Text style={styles.emptyText}>
              Tocá el botón de la cámara de abajo para identificar tu primera
              planta.
            </Text>
            <MaterialCommunityIcons
              name="arrow-down"
              size={24}
              color={COLORS.primary}
              style={styles.emptyArrow}
            />
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {recent.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => openIdentification(item.id)}
                style={({ pressed }) => [
                  styles.recentCard,
                  pressed && styles.pressed,
                ]}
              >
                <IdentificationImage
                  item={item}
                  style={styles.recentPhoto}
                  iconSize={36}
                />
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {displayName(item)}
                </Text>
                <Text style={styles.cardSubtitle} numberOfLines={1}>
                  {item.nombreCientifico}
                </Text>
                <Text style={styles.cardDate} numberOfLines={1}>
                  {formatRelativeDate(item.createdAt)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </ScrollView>
      <Snackbar
        visible={watered !== null}
        onDismiss={() => setWatered(null)}
        duration={5000}
        // arriba del botón de la cámara, que sobresale de la barra.
        wrapperStyle={styles.snackbar}
        action={{
          label: 'Deshacer',
          textColor: TIPO_STYLE.planta.strong,
          onPress: () => {
            if (watered) undoWater(watered);
          },
        }}
      >
        Listo, quedó regada hoy
      </Snackbar>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  greeting: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  name: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  stat: {
    flex: 1,
    borderRadius: 16,
    padding: 12,
    gap: 2,
  },
  statCount: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  toxic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TOXIC_STYLE.background,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: -8,
    marginBottom: 28,
  },
  toxicBody: {
    flex: 1,
  },
  toxicTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: TOXIC_STYLE.text,
  },
  toxicText: {
    fontSize: 13,
    color: TOXIC_STYLE.text,
    marginTop: 1,
  },
  toxicLink: {
    fontSize: 13,
    fontWeight: '700',
    color: TOXIC_STYLE.text,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  sectionSpaced: {
    marginTop: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionLink: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  sectionHint: {
    fontSize: 13,
    fontWeight: '600',
    color: WATER_TEXT,
  },
  loader: {
    marginTop: 24,
  },
  // los carruseles llegan hasta el borde de la pantalla (anulan el padding de 20).
  carousel: {
    marginHorizontal: -20,
  },
  carouselContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
  },
  gardenCard: {
    width: 116,
    gap: 6,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  gardenThumb: {
    width: '100%',
    height: 76,
    borderRadius: 12,
  },
  gardenName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  waterButton: {
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  waterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.white,
  },
  snackbar: {
    bottom: 24,
  },
  gardenEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceMuted,
  },
  gardenEmptyText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  recentCard: {
    width: 150,
  },
  recentPhoto: {
    width: 150,
    height: 150,
    borderRadius: 16,
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  cardSubtitle: {
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  cardDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  emptyArrow: {
    marginTop: 8,
  },
});
