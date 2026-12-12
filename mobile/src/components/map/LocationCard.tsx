import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LeafletMap } from './LeafletMap';
import { COLORS } from '../../config/constants';
import type { Identification } from '../../types';

// abre la app de mapas del teléfono en ese punto (Google Maps en Android, Mapas en iOS).
async function openInMaps(lat: number, lng: number, label: string) {
  const name = encodeURIComponent(label);
  const native = Platform.select({
    android: `geo:${lat},${lng}?q=${lat},${lng}(${name})`,
    ios: `https://maps.apple.com/?ll=${lat},${lng}&q=${name}`,
  });
  const web = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  try {
    await Linking.openURL(native ?? web);
  } catch {
    // sin app de mapas: el navegador sabe abrir Google Maps.
    await Linking.openURL(web).catch(() => {});
  }
}

// "Dónde la encontraste" en la ficha: un mapa chico con un pin, o un aviso si no hay ubicación.
export function LocationCard({ item }: { item: Identification }) {
  const { latitude, longitude } = item;
  const hasLocation = latitude != null && longitude != null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Dónde la encontraste</Text>

      {hasLocation ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir la ubicación en la app de mapas"
            onPress={() => openInMaps(latitude, longitude, item.nombreComun)}
            style={({ pressed }) => [styles.map, pressed && styles.pressed]}
          >
            {/* el mapa no recibe toques: el toque lo maneja el Pressable de afuera. */}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <LeafletMap
                style={StyleSheet.absoluteFill}
                interactive={false}
                pins={[{ id: item.id, latitude, longitude, tipo: item.tipo }]}
              />
            </View>
          </Pressable>
          <Text style={styles.hint}>
            Tocá el mapa para abrirlo en tu app de mapas.
          </Text>
        </>
      ) : (
        <View style={styles.empty}>
          <MaterialCommunityIcons
            name="map-marker-off-outline"
            size={20}
            color={COLORS.textSecondary}
          />
          <Text style={styles.emptyText}>
            Esta identificación no tiene ubicación. Las nuevas la guardan solas
            si le das permiso de ubicación a la app.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 10,
  },
  map: {
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
  },
  pressed: {
    opacity: 0.85,
  },
  hint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C9D3BF',
    borderRadius: 16,
    padding: 14,
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
});
