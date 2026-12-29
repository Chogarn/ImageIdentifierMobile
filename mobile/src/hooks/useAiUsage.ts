import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { apiClient } from '../services/api';
import type { AiUsage } from '../types';

// cuántas consultas a la IA quedan hoy. Se vuelve a pedir cada vez que la pantalla toma
// foco. Es null mientras carga y si no se pudo saber: en ese caso no se muestra nada.
export function useAiUsage(): AiUsage | null {
  const [usage, setUsage] = useState<AiUsage | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      apiClient<AiUsage>('/identification/usage')
        .catch(() => null)
        .then((data) => {
          if (active) setUsage(data);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return usage;
}
