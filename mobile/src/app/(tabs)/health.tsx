import { SectionList, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { Button } from '../../components/ui/Button';
import { HealthRow } from '../../components/identification/HealthRow';
import { useIdentifications } from '../../hooks/useIdentifications';
import { useLatestDiagnoses } from '../../hooks/useLatestDiagnoses';
import { splitByHealth } from '../../services/health';
import { COLORS } from '../../config/constants';

// salud de las plantas con su último diagnóstico: arriba las que tienen un problema.
// Las repetidas no se agrupan: dos fotos de la misma especie pueden ser dos plantas.
export default function HealthScreen() {
  const insets = useSafeAreaInsets();
  const { items, loading, refreshing, error, refresh, retry } =
    useIdentifications();

  const health = useLatestDiagnoses();

  const plants = items.filter((item) => item.tipo === 'planta');
  const { attention, rest } = splitByHealth(plants, health.diagnoses ?? []);
  const sections = [
    { title: 'Para atender', data: attention },
    { title: 'Las demás', data: rest },
  ].filter((section) => section.data.length > 0);
  const failed = plants.length > 0 && !health.loading && !health.diagnoses;

  const refreshAll = () => Promise.all([refresh(), health.reload()]);

  return (
    <AuthGuard>
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Salud de tus plantas</Text>
        <Text style={styles.subtitle}>
          {health.diagnoses?.length
            ? 'Tocá una planta para ver su historial, o el estetoscopio para revisarla.'
            : 'Tocá la planta que se ve mal y sacale una foto de cerca.'}
        </Text>

        {loading || health.loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          // la lista se dibuja siempre (también vacía) para que funcione el pull-to-refresh.
          <SectionList
            sections={sections}
            keyExtractor={({ plant }) => plant.id}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={
              plants.length === 0 ? styles.emptyList : styles.list
            }
            refreshing={refreshing}
            onRefresh={refreshAll}
            ListHeaderComponent={
              failed ? (
                <Text style={styles.notice}>
                  No pudimos cargar los diagnósticos. Deslizá hacia abajo para
                  reintentar.
                </Text>
              ) : null
            }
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
            // sin ninguna para atender, es una sola lista y el título sobra.
            renderSectionHeader={({ section }) =>
              attention.length > 0 ? (
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {section.title} · {section.data.length}
                </Text>
              ) : null
            }
            renderItem={({ item, index, section }) => (
              <HealthRow
                {...item}
                known={health.diagnoses !== null}
                divider={index < section.data.length - 1}
              />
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 14,
  },
  notice: {
    fontSize: 13,
    color: COLORS.error,
    marginTop: 8,
  },
});
