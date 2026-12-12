import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from '../ui/Button';
import { GardenSheet, type GardenSheetValues } from './GardenSheet';
import { WaterBadge } from './WaterBadge';
import { useGarden } from '../../hooks/useGarden';
import {
  daysUntilWatering,
  formatTime,
  requestReminderPermission,
} from '../../services/reminders';
import { COLORS } from '../../config/constants';
import type {
  GardenPlant,
  GardenPlantInput,
  Identification,
} from '../../types';

const DEFAULT_DAYS = 7;

function lastWateredText(plant: GardenPlant): string {
  const days = plant.intervalDays - daysUntilWatering(plant);
  if (days <= 0) return 'regada hoy';
  if (days === 1) return 'regada ayer';
  return `último riego hace ${days} días`;
}

// "Mi jardín" dentro de la ficha de una planta: agregarla, marcar el riego, editar o sacarla.
// No se agrega nada solo: hasta que el usuario toca "Agregar" no hay riego ni avisos.
export function GardenCard({ item }: { item: Identification }) {
  const garden = useGarden();
  const plant = garden.byIdentification(item.id);
  const [sheet, setSheet] = useState<'add' | 'edit' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (garden.loading) return null;

  const suggestedDays = item.detalles?.planta?.cuidados?.diasRiego;
  const initial: GardenSheetValues = plant
    ? {
        intervalDays: plant.intervalDays,
        reminderHour: plant.reminderHour,
        reminderMinute: plant.reminderMinute,
      }
    : {
        intervalDays: suggestedDays
          ? Math.min(60, Math.max(1, Math.round(suggestedDays)))
          : DEFAULT_DAYS,
        reminderHour: 9,
        reminderMinute: 0,
      };

  const saveNew = async (input: GardenPlantInput) => {
    await garden.add(item.id, input);
    // el permiso se pide recién acá, cuando el usuario quiere avisos. Si algo de las
    // notificaciones falla, la planta ya quedó guardada: no se muestra como error.
    const allowed = await requestReminderPermission().catch(() => false);
    if (allowed) {
      // ahora que hay permiso, programa el aviso de la planta recién agregada.
      await garden.reload();
      setNotice(null);
    } else {
      setNotice(
        'Sin permiso para notificaciones no te podemos avisar. Activalo en los ajustes del celular.',
      );
    }
  };

  const water = async () => {
    if (!plant) return;
    setBusy(true);
    try {
      await garden.water(plant.id);
    } catch (err) {
      Alert.alert(
        'No pudimos guardarlo',
        err instanceof Error ? err.message : 'Probá de nuevo.',
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    if (!plant) return;
    Alert.alert(
      'Sacar del jardín',
      'Se borra la frecuencia de riego y no te vamos a avisar más. La planta sigue en tu colección.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sacar',
          style: 'destructive',
          onPress: () => {
            garden
              .remove(plant.id)
              .catch((err) =>
                Alert.alert(
                  'No pudimos sacarla',
                  err instanceof Error ? err.message : 'Probá de nuevo.',
                ),
              );
          },
        },
      ],
    );
  };

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons
            name="flower-outline"
            size={18}
            color={COLORS.primaryDark}
          />
          <Text style={styles.title}>Mi jardín</Text>
        </View>
        {plant && <WaterBadge plant={plant} />}
      </View>

      {plant ? (
        <>
          <Text style={styles.text}>
            Cada {plant.intervalDays}{' '}
            {plant.intervalDays === 1 ? 'día' : 'días'} ·{' '}
            {lastWateredText(plant)} · aviso{' '}
            {formatTime(plant.reminderHour, plant.reminderMinute)}
          </Text>
          <Button onPress={water} loading={busy} style={styles.button}>
            Ya la regué
          </Button>
          <View style={styles.links}>
            <Pressable onPress={() => setSheet('edit')} hitSlop={8}>
              <Text style={styles.link}>Editar</Text>
            </Pressable>
            <Pressable onPress={confirmRemove} hitSlop={8}>
              <Text style={[styles.link, styles.danger]}>Sacar del jardín</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.text}>
            ¿La tenés en casa? Te avisamos cuando toque regarla.
          </Text>
          <Button onPress={() => setSheet('add')} style={styles.button}>
            Agregar a mi jardín
          </Button>
        </>
      )}

      {notice && <Text style={styles.notice}>{notice}</Text>}

      {sheet && (
        <GardenSheet
          visible
          mode={sheet}
          initial={initial}
          suggested={sheet === 'add' && suggestedDays != null}
          onClose={() => setSheet(null)}
          onSave={
            sheet === 'add'
              ? saveNew
              : (input) => garden.update(plant!.id, input)
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  text: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  button: {
    marginTop: 12,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  link: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  danger: {
    color: COLORS.error,
  },
  notice: {
    fontSize: 12,
    color: COLORS.secondary,
    marginTop: 10,
  },
});
