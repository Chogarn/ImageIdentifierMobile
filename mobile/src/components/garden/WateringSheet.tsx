import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomSheet } from '../ui/BottomSheet';
import { formatRelativeDate } from '../../hooks/useIdentifications';
import {
  averageInterval,
  daysBetween,
  formatDays,
} from '../../services/waterings';
import { COLORS, WATER_STYLE } from '../../config/constants';
import type { GardenPlant, Watering } from '../../types';

interface WateringSheetProps {
  name: string;
  plant: GardenPlant;
  onRemove: (wateringId: string) => Promise<void>;
  onClose: () => void;
}

// historial de riego: el promedio real contra lo configurado, y cada riego con su fecha.
export function WateringSheet({
  name,
  plant,
  onRemove,
  onClose,
}: WateringSheetProps) {
  const [removing, setRemoving] = useState(false);
  const { waterings } = plant;
  const average = averageInterval(waterings);

  const remove = async (id: string) => {
    setRemoving(true);
    try {
      await onRemove(id);
    } catch (err) {
      Alert.alert(
        'No pudimos borrarlo',
        err instanceof Error ? err.message : 'Probá de nuevo.',
      );
    } finally {
      setRemoving(false);
    }
  };

  const confirmRemove = (watering: Watering, isLast: boolean) =>
    Alert.alert(
      'Borrar riego',
      `Se borra el riego de ${formatRelativeDate(watering.wateredAt)}.${
        isLast ? ' El próximo aviso se calcula con el anterior.' : ''
      }`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: () => remove(watering.id),
        },
      ],
    );

  return (
    <BottomSheet title="Historial de riego" subtitle={name} onClose={onClose}>
      {average === null ? (
        <Text style={styles.few}>
          Todavía hay pocos riegos para calcular un promedio.
        </Text>
      ) : (
        <View style={styles.stats}>
          <Stat label="La regás cada" days={average} />
          <Stat label="Configuraste cada" days={plant.intervalDays} />
        </View>
      )}
      <ScrollView style={styles.list}>
        {waterings.map((watering, index) => {
          const previous = waterings[index + 1];
          const date = formatRelativeDate(watering.wateredAt);
          return (
            <View
              key={watering.id}
              style={[styles.row, !!previous && styles.divider]}
            >
              <View style={styles.icon}>
                <MaterialCommunityIcons
                  name="water-outline"
                  size={18}
                  color={WATER_STYLE.text}
                />
              </View>
              <View style={styles.body}>
                <Text style={styles.date}>
                  {date.charAt(0).toUpperCase() + date.slice(1)}
                </Text>
                <Text style={styles.detail}>
                  {previous
                    ? `${formatDays(daysBetween(previous, watering))} después del anterior`
                    : 'Primer riego anotado'}
                </Text>
              </View>
              {/* el único que queda no se borra: de ahí sale el próximo aviso. */}
              {waterings.length > 1 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Borrar el riego de ${date}`}
                  onPress={() => confirmRemove(watering, index === 0)}
                  disabled={removing}
                  hitSlop={12}
                >
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={20}
                    color={COLORS.textSecondary}
                  />
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

function Stat({ label, days }: { label: string; days: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.detail}>{label}</Text>
      <Text style={styles.value}>{formatDays(days)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  few: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 14,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  stat: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  value: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  list: {
    marginTop: 8,
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WATER_STYLE.background,
  },
  body: {
    flex: 1,
  },
  date: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  detail: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
});
