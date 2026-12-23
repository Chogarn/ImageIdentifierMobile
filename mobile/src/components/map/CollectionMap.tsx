import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LeafletMap } from './LeafletMap';
import { IdentificationImage } from '../identification/IdentificationImage';
import { displayName } from '../../services/names';
import { COLORS } from '../../config/constants';
import type { Identification } from '../../types';

type Located = Identification & { latitude: number; longitude: number };

function isLocated(item: Identification): item is Located {
  return item.latitude != null && item.longitude != null;
}

// lugar que tapa la tarjeta de abajo: el encuadre lo deja libre.
const CARD_SPACE = 150;

// la colección en un mapa: un pin por identificación con ubicación.
// tocar un pin muestra su tarjeta abajo; tocar la tarjeta abre la ficha.
export function CollectionMap({
  items,
  onOpen,
}: {
  items: Identification[];
  onOpen: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const located = items.filter(isLocated);
  const missing = items.length - located.length;
  const selected = located.find((item) => item.id === selectedId) ?? null;

  if (items.length > 0 && located.length === 0) {
    return (
      <View style={styles.center}>
        <MaterialCommunityIcons
          name="map-marker-off-outline"
          size={36}
          color={COLORS.textSecondary}
        />
        <Text style={styles.emptyTitle}>Todavía no hay nada en el mapa</Text>
        <Text style={styles.emptyText}>
          Las identificaciones nuevas guardan dónde las hiciste si le das
          permiso de ubicación a la app.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LeafletMap
        style={StyleSheet.absoluteFill}
        pins={located.map(({ id, latitude, longitude, tipo }) => ({
          id,
          latitude,
          longitude,
          tipo,
        }))}
        selectedId={selectedId}
        bottomPadding={CARD_SPACE}
        onPinPress={setSelectedId}
        // tocar el mapa (no un pin) cierra la tarjeta.
        onMapPress={() => setSelectedId(null)}
      />

      {missing > 0 && (
        <View style={styles.missing}>
          <Text style={styles.missingText}>{missing} sin ubicación</Text>
        </View>
      )}

      {selected && (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpen(selected.id)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
          <IdentificationImage
            item={selected}
            style={styles.cardImage}
            iconSize={22}
          />
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {displayName(selected)}
            </Text>
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {selected.nombreCientifico}
            </Text>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={COLORS.textSecondary}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    marginTop: 8,
    backgroundColor: COLORS.surfaceMuted,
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
  missing: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: COLORS.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  missingText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pressed: {
    opacity: 0.85,
  },
  cardImage: {
    width: 52,
    height: 52,
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardBody: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  cardSubtitle: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
});
