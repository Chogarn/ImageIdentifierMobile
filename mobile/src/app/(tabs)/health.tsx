import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { Button } from '../../components/ui/Button';
import { IdentificationImage } from '../../components/identification/IdentificationImage';
import { useIdentifications } from '../../hooks/useIdentifications';
import { COLORS } from '../../config/constants';

// diagnóstico desde la barra: el usuario elige cuál de sus plantas se ve mal
// y sigue al mismo flujo que el botón "¿Qué le pasa?" de la ficha.
export default function HealthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, loading, refreshing, error, refresh, retry } =
    useIdentifications();

  const plants = items.filter((item) => item.tipo === 'planta');

  return (
    <AuthGuard>
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Salud de tus plantas</Text>
        <Text style={styles.subtitle}>
          Elegí la planta que se ve mal y sacale una foto de cerca.
        </Text>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          // la lista se dibuja siempre (también vacía) para que funcione el pull-to-refresh.
          <FlatList
            data={plants}
            keyExtractor={(item) => item.id}
            contentContainerStyle={
              plants.length === 0 ? styles.emptyList : styles.list
            }
            refreshing={refreshing}
            onRefresh={refresh}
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
                    <MaterialCommunityIcons
                      name="sprout"
                      size={40}
                      color={COLORS.primary}
                    />
                    <Text style={styles.emptyTitle}>Todavía no tenés plantas</Text>
                    <Text style={styles.emptyText}>
                      Primero identificá una planta con el botón de la cámara.
                      Después vas a poder diagnosticarla desde acá.
                    </Text>
                  </>
                )}
              </View>
            }
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Diagnosticar ${item.nombreComun}`}
                onPress={() =>
                  router.push({
                    pathname: '/diagnose/[id]',
                    params: { id: item.id, nombre: item.nombreComun },
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  index < plants.length - 1 && styles.rowDivider,
                  pressed && styles.pressed,
                ]}
              >
                <IdentificationImage
                  item={item}
                  style={styles.thumb}
                  iconSize={24}
                />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.nombreComun}
                  </Text>
                  <Text style={styles.rowSubtitle} numberOfLines={1}>
                    {item.nombreCientifico}
                  </Text>
                </View>
                <View style={styles.action}>
                  <MaterialCommunityIcons
                    name="stethoscope"
                    size={16}
                    color={COLORS.primaryDark}
                  />
                  <Text style={styles.actionText}>Diagnosticar</Text>
                </View>
              </Pressable>
            )}
          />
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
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
    paddingHorizontal: 20,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    paddingHorizontal: 20,
    marginTop: 4,
    marginBottom: 8,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyList: {
    flexGrow: 1,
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
  list: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pressed: {
    opacity: 0.85,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  rowSubtitle: {
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoft,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
});
