import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomSheet } from '../ui/BottomSheet';
import { WaterBadge } from '../garden/WaterBadge';
import { IdentificationImage } from './IdentificationImage';
import { formatRelativeDate } from '../../hooks/useIdentifications';
import { COLORS, FAVORITE_COLOR } from '../../config/constants';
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
          const date = formatRelativeDate(item.createdAt);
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
                {/* con apodo se distingue por el nombre; sin apodo, por la fecha. */}
                <Text style={styles.name} numberOfLines={1}>
                  {item.apodo || date}
                </Text>
                <Text style={styles.detail} numberOfLines={1}>
                  {item.apodo ? date : 'Sin apodo'}
                  {item.notas ? ' · con notas' : ''}
                </Text>
              </View>
              {item.favorita && (
                <MaterialCommunityIcons
                  name="heart"
                  size={18}
                  color={FAVORITE_COLOR}
                  accessibilityLabel="Favorita"
                />
              )}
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
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  detail: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
});
