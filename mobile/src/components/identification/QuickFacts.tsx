import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PlantTab } from './PlantTabs';
import {
  TONES,
  TOXICITY,
  healthSummary,
  wateringSummary,
  type Tone,
} from '../../services/plantStatus';
import type { DetallesPlanta, Diagnosis, GardenPlant } from '../../types';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface QuickFactsProps {
  detalles: DetallesPlanta;
  gardenPlant?: GardenPlant;
  latestDiagnosis?: Diagnosis;
  // tocar un dato abre la pestaña donde está explicado.
  onOpen: (tab: PlantTab) => void;
}

// lo esencial de la planta de un vistazo: riego, toxicidad y salud.
export function QuickFacts({
  detalles,
  gardenPlant,
  latestDiagnosis,
  onOpen,
}: QuickFactsProps) {
  const facts: { tab: PlantTab; tone: Tone; icon: IconName; title: string }[] = [
    {
      tab: 'cuidados',
      icon: 'water-outline',
      ...wateringSummary(gardenPlant, detalles.cuidados.diasRiego),
    },
    {
      tab: 'planta',
      ...(TOXICITY[detalles.toxicidad.esToxica] ?? TOXICITY.desconocido),
    },
    { tab: 'salud', ...healthSummary(detalles.salud, latestDiagnosis) },
  ];

  return (
    <View style={styles.row}>
      {facts.map(({ tab, tone, icon, title }) => (
        <Pressable
          key={tab}
          accessibilityRole="button"
          accessibilityHint="Ver el detalle"
          onPress={() => onOpen(tab)}
          style={({ pressed }) => [
            styles.fact,
            { backgroundColor: TONES[tone].background },
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons name={icon} size={24} color={TONES[tone].icon} />
          <Text style={[styles.title, { color: TONES[tone].text }]}>{title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  fact: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
});
