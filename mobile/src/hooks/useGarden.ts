import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { apiClient } from '../services/api';
import { syncReminders } from '../services/reminders';
import type { GardenPlant, GardenPlantInput } from '../types';

// "Mi jardín": las plantas que el usuario tiene en casa. Se recarga cada vez que la
// pantalla vuelve a estar en foco, y después de cada cambio reprograma los avisos de riego.
export function useGarden() {
  const [plants, setPlants] = useState<GardenPlant[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const data = await apiClient<GardenPlant[]>('/garden');
      setPlants(data);
      // si falla programar (ej: sin permiso), el jardín se ve igual.
      syncReminders(data).catch(() => {});
    } catch {
      // sin conexión: se queda con lo último que tenía.
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const add = async (identificationId: string, input: GardenPlantInput) => {
    await apiClient('/garden', {
      method: 'POST',
      body: JSON.stringify({ identificationId, ...input }),
    });
    await reload();
  };

  const update = async (id: string, input: GardenPlantInput) => {
    await apiClient(`/garden/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    await reload();
  };

  const water = async (id: string) => {
    await apiClient(`/garden/${id}/water`, { method: 'POST' });
    await reload();
  };

  const remove = async (id: string) => {
    await apiClient(`/garden/${id}`, { method: 'DELETE' });
    await reload();
  };

  const byIdentification = (identificationId: string) =>
    plants.find((p) => p.identificationId === identificationId);

  return {
    plants,
    loading,
    reload,
    add,
    update,
    water,
    remove,
    byIdentification,
  };
}
