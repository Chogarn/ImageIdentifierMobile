import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { apiClient } from '../services/api';
import type { Diagnosis } from '../types';

// el último diagnóstico de cada planta. `diagnoses` es null hasta que se cargan: así la
// pantalla no dice "Sin revisar" cuando en realidad no pudo preguntarle al servidor.
// Se recarga al volver a la pantalla, ej: después de diagnosticar una planta.
export function useLatestDiagnoses() {
  const [diagnoses, setDiagnoses] = useState<Diagnosis[] | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setDiagnoses(
        await apiClient<Diagnosis[]>('/identification/diagnoses/latest'),
      );
    } catch {
      // se queda con lo último que se pudo cargar (o null si nunca se pudo).
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { diagnoses, loading, reload };
}
