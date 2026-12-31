import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { COLORS } from '../../config/constants';

export type PlantTab = 'cuidados' | 'salud' | 'planta' | 'registro';

export const TABS_HEIGHT = 48;

const TABS: { key: PlantTab; label: string }[] = [
  { key: 'cuidados', label: 'Cuidados' },
  { key: 'salud', label: 'Salud' },
  { key: 'planta', label: 'La planta' },
  { key: 'registro', label: 'Tu registro' },
];

interface PlantTabsProps {
  value: PlantTab;
  onChange: (tab: PlantTab) => void;
}

// pestañas de la ficha de una planta.
export function PlantTabs({ value, onChange }: PlantTabsProps) {
  return (
    <View accessibilityRole="tablist" style={styles.bar}>
      {TABS.map(({ key, label }) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(key)}
            style={[styles.tab, selected && styles.selected]}
          >
            <Text
              style={[styles.label, selected && styles.selectedLabel]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: TABS_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  selected: {
    borderBottomColor: COLORS.primary,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  selectedLabel: {
    color: COLORS.primaryDark,
  },
});
