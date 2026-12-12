import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { Button } from '../ui/Button';
import { formatTime } from '../../services/reminders';
import { COLORS } from '../../config/constants';
import type { GardenPlantInput } from '../../types';

const MIN_DAYS = 1;
const MAX_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

type LastWatered = 'hoy' | 'ayer' | 'atrasada';

const LAST_WATERED: { value: LastWatered; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
  { value: 'atrasada', label: 'Hace unos días' },
];

export interface GardenSheetValues {
  intervalDays: number;
  reminderHour: number;
  reminderMinute: number;
}

interface GardenSheetProps {
  visible: boolean;
  // 'add' muestra "¿cuándo la regaste?"; 'edit' solo frecuencia y hora.
  mode: 'add' | 'edit';
  initial: GardenSheetValues;
  // true si los días iniciales vienen de la sugerencia de Gemini.
  suggested?: boolean;
  onClose: () => void;
  onSave: (input: GardenPlantInput) => Promise<void>;
}

// hoja de abajo para agregar una planta al jardín o cambiar su riego.
// El componente se vuelve a montar cada vez que se abre (ver GardenCard), así arranca
// siempre con los valores actuales.
export function GardenSheet({
  visible,
  mode,
  initial,
  suggested = false,
  onClose,
  onSave,
}: GardenSheetProps) {
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState(initial.intervalDays);
  const [hour, setHour] = useState(initial.reminderHour);
  const [minute, setMinute] = useState(initial.reminderMinute);
  const [lastWatered, setLastWatered] = useState<LastWatered>('hoy');
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickerValue = new Date();
  pickerValue.setHours(hour, minute, 0, 0);

  const setTime = (date: Date) => {
    setHour(date.getHours());
    setMinute(date.getMinutes());
  };

  const openTimePicker = () => {
    if (Platform.OS === 'android') {
      // en Android es un diálogo nativo; en iOS se muestra la ruedita debajo.
      DateTimePickerAndroid.open({
        value: pickerValue,
        mode: 'time',
        is24Hour: true,
        onValueChange: (_event, date) => setTime(date),
      });
    } else {
      setShowIosPicker((v) => !v);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const input: GardenPlantInput = {
      intervalDays: days,
      reminderHour: hour,
      reminderMinute: minute,
    };
    if (mode === 'add') {
      // "hace unos días" = ya le toca: el último riego fue hace `days` días.
      const daysAgo =
        lastWatered === 'hoy' ? 0 : lastWatered === 'ayer' ? 1 : days;
      input.lastWateredAt = new Date(
        Date.now() - daysAgo * DAY_MS,
      ).toISOString();
    }
    try {
      await onSave(input);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardarlo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Cerrar"
      />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>
          {mode === 'add' ? 'Agregar a mi jardín' : 'Riego'}
        </Text>

        <Text style={styles.label}>Regar cada</Text>
        <View style={styles.stepper}>
          <StepButton
            icon="minus"
            label="Menos días"
            onPress={() => setDays((d) => Math.max(MIN_DAYS, d - 1))}
          />
          <Text style={styles.days}>
            {days} {days === 1 ? 'día' : 'días'}
          </Text>
          <StepButton
            icon="plus"
            label="Más días"
            onPress={() => setDays((d) => Math.min(MAX_DAYS, d + 1))}
          />
        </View>
        {suggested && days === initial.intervalDays && (
          <View style={styles.hint}>
            <MaterialCommunityIcons
              name="creation-outline"
              size={14}
              color={COLORS.textSecondary}
            />
            <Text style={styles.hintText}>Sugerido para esta especie</Text>
          </View>
        )}

        {mode === 'add' && (
          <>
            <Text style={[styles.label, styles.spaced]}>
              La regaste por última vez
            </Text>
            <View style={styles.chips}>
              {LAST_WATERED.map((option) => {
                const active = option.value === lastWatered;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setLastWatered(option.value)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        <Text style={[styles.label, styles.spaced]}>Aviso a las</Text>
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(hour, minute)}</Text>
          <Pressable
            onPress={openTimePicker}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.link}>Cambiar</Text>
          </Pressable>
        </View>
        {showIosPicker && (
          <DateTimePicker
            value={pickerValue}
            mode="time"
            display="spinner"
            onValueChange={(_event, date) => setTime(date)}
          />
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <Button onPress={save} loading={saving} style={styles.save}>
          Guardar
        </Button>
      </View>
    </Modal>
  );
}

function StepButton({
  icon,
  label,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={20}
        color={COLORS.primaryDark}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  spaced: {
    marginTop: 18,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 6,
  },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  days: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    minWidth: 90,
    textAlign: 'center',
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  hintText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceMuted,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.white,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
    marginTop: 4,
  },
  time: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  link: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  error: {
    color: COLORS.error,
    fontSize: 13,
    marginTop: 12,
  },
  save: {
    marginTop: 20,
  },
});
