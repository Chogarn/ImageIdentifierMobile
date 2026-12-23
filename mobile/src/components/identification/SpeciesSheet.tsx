import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomSheet } from '../ui/BottomSheet';
import { WaterBadge } from '../garden/WaterBadge';
import { IdentificationImage } from './IdentificationImage';
import { formatRelativeDate } from '../../hooks/useIdentifications';
import { COLORS } from '../../config/constants';
import type { SpeciesGroup } from '../../services/collection';
import type { GardenPlant } from '../../types';

interface SpeciesSheetProps {
  group: SpeciesGroup;
  gardenPlant: (identificationId: string) => GardenPlant | undefined;
  onOpen: (id: string) => void;
  onClose: () => void;
}

// todas las fotos de una especie repetida; tocar una abre su ficha.
export function SpeciesSheet({
  group,
  gardenPlant,
  onOpen,
  onClose,
}: SpeciesSheetProps) {
  const [first] = group.items;
  return (
    <BottomSheet
      title={first.nombreComun}
      subtitle={`${first.nombreCientifico} · ${group.items.length} fotos`}
      onClose={onClose}
    >
      <ScrollView style={styles.list}>
        {group.items.map((item, index) => {
          const plant = gardenPlant(item.id);
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => [
                styles.row,
                index < group.items.length - 1 && styles.divider,
                pressed && styles.pressed,
              ]}
            >
              <IdentificationImage
                item={item}
                style={styles.thumb}
                iconSize={22}
              />
              <View style={styles.body}>
                <Text style={styles.date}>
                  {formatRelativeDate(item.createdAt)}
                </Text>
                {item.probabilidad != null && (
                  <Text style={styles.detail}>{item.probabilidad}% seguro</Text>
                )}
              </View>
              {plant && (
                <View>
                  <WaterBadge plant={plant} />
                </View>
              )}
              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={COLORS.textSecondary}
              />
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    marginTop: 6,
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pressed: {
    opacity: 0.7,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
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
