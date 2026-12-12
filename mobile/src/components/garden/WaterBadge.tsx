import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { isDue, wateringLabel } from '../../services/reminders';
import type { GardenPlant } from '../../types';

// etiqueta de riego: ámbar si ya toca, azul si falta.
export const WATER_TONES = {
  due: { background: '#FAEEDA', text: '#633806' },
  later: { background: '#E6F1FB', text: '#0C447C' },
} as const;

export function WaterBadge({
  plant,
  compact = false,
}: {
  plant: GardenPlant;
  // en las tarjetas de la colección: "Hoy" en vez de "Toca regar hoy".
  compact?: boolean;
}) {
  const due = isDue(plant);
  const tone = due ? WATER_TONES.due : WATER_TONES.later;
  const label = compact && due ? 'Hoy' : wateringLabel(plant);

  return (
    <View style={[styles.badge, { backgroundColor: tone.background }]}>
      <MaterialCommunityIcons
        name="water-outline"
        size={12}
        color={tone.text}
      />
      <Text style={[styles.text, { color: tone.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
  },
});
