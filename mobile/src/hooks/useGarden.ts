import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { apiClient } from '../services/api';
import { startOfDay, syncReminders } from '../services/reminders';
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

  // devuelve el id del riego, para poder deshacerlo (null si hoy ya estaba regada).
  const water = async (id: string) => {
    const { wateringId } = await apiClient<{ wateringId: string | null }>(
      `/garden/${id}/water`,
      {
        method: 'POST',
        body: JSON.stringify({ dayStart: startOfDay(new Date()).toISOString() }),
      },
    );
    await reload();
    return wateringId;
  };

  const removeWatering = async (id: string, wateringId: string) => {
    await apiClient(`/garden/${id}/waterings/${wateringId}`, {
      method: 'DELETE',
    });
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
    removeWatering,
    remove,
    byIdentification,
  };
}
