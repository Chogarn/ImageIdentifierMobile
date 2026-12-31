import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Button } from '../../components/ui/Button';
import { IdentificationResult } from '../../components/identification/IdentificationResult';
import { DiagnosisCard } from '../../components/identification/DiagnosisCard';
import { apiClient } from '../../services/api';
import { displayName } from '../../services/names';
import { COLORS } from '../../config/constants';
import type { Diagnosis, Identification } from '../../types';

export default function IdentificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Identification | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);

  useEffect(() => {
    let cancelled = false;

    apiClient<Identification>(`/identification/${id}`)
      .then((data) => {
        if (!cancelled) setItem(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'No pudimos cargar el detalle.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  // diagnósticos de la planta. Se recargan al volver de la pantalla de diagnóstico.
  useFocusEffect(
    useCallback(() => {
      if (item?.tipo !== 'planta') return;
      apiClient<Diagnosis[]>(`/identification/${id}/diagnoses`)
        .then(setDiagnoses)
        // si falla, la ficha se ve igual, solo sin el historial de diagnósticos.
        .catch(() => {});
    }, [id, item?.tipo]),
  );

  const remove = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiClient(`/identification/${id}`, { method: 'DELETE' });
      router.back();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No pudimos eliminarla.',
      );
      setDeleting(false);
    }
  };

  const confirmRemove = () => {
    Alert.alert(
      'Eliminar identificación',
      'Se borran también sus fotos, notas y diagnósticos. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: remove },
      ],
    );
  };

  // mientras carga (o si falló la carga) no hay foto que mostrar: encabezado simple.
  if (loading || !item) {
    return (
      <AuthGuard>
        <View style={styles.container}>
          <ScreenHeader title="Detalle" />
          <View style={styles.center}>
            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} />
            ) : (
              <Text style={styles.error}>{error}</Text>
            )}
          </View>
        </View>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <IdentificationResult
        item={item}
        onItemChange={setItem}
        latestDiagnosis={diagnoses[0]}
        health={
          <View style={styles.diagnoses}>
            <Text style={styles.sectionTitle}>¿Tu planta se ve mal?</Text>
            <Text style={styles.sectionText}>
              Sacale una foto de cerca a la parte afectada y te decimos qué le
              pasa y qué hacer.
            </Text>
            <Button
              onPress={() =>
                router.push({
                  pathname: '/diagnose/[id]',
                  params: { id: item.id, nombre: displayName(item) },
                })
              }
            >
              ¿Qué le pasa?
            </Button>
            {diagnoses.length > 0 && (
              <>
                <Text style={styles.historyTitle}>Diagnósticos anteriores</Text>
                {diagnoses.map((diagnosis) => (
                  <DiagnosisCard key={diagnosis.id} diagnosis={diagnosis} />
                ))}
              </>
            )}
          </View>
        }
        remove={
          <>
            <Button
              mode="text"
              danger
              onPress={confirmRemove}
              loading={deleting}
              disabled={deleting}
            >
              Eliminar de mi colección
            </Button>
            {error && <Text style={styles.error}>{error}</Text>}
          </>
        }
      />
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  error: {
    color: COLORS.error,
    textAlign: 'center',
  },
  diagnoses: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 8,
  },
});
