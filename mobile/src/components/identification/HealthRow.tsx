import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { IdentificationImage } from './IdentificationImage';
import {
  formatDaysAgo,
  formatRelativeDate,
} from '../../hooks/useIdentifications';
import { ESTADO, URGENCIA, type PlantHealth } from '../../services/health';
import { displayName } from '../../services/names';
import { COLORS } from '../../config/constants';
import type { Diagnosis } from '../../types';

function describe(diagnosis: Diagnosis) {
  const when = formatDaysAgo(diagnosis.createdAt);

  if (diagnosis.estado === 'problema') {
    const urgencia = URGENCIA[diagnosis.urgencia] ?? URGENCIA.media;
    return { ...urgencia, detail: diagnosis.problema, when };
  }
  if (diagnosis.estado === 'sana') {
    return { ...ESTADO.sana, label: ESTADO.sana.title, detail: 'Revisada', when };
  }
  return {
    ...ESTADO.no_determinado,
    label: 'No se pudo evaluar',
    detail: 'Probá con otra foto',
    when,
  };
}

interface HealthRowProps extends PlantHealth {
  // false si no se pudieron cargar los diagnósticos: no se afirma que esté sin revisar.
  known: boolean;
  divider: boolean;
}

// una planta en Salud. Son dos botones: la fila abre la ficha (donde está el historial)
// y el estetoscopio va directo a sacarle una foto nueva.
export function HealthRow({ plant, diagnosis, known, divider }: HealthRowProps) {
  const router = useRouter();
  const status = diagnosis ? describe(diagnosis) : null;
  const neverChecked = known && !diagnosis;
  const photoDate = `foto: ${formatRelativeDate(plant.createdAt)}`;

  const diagnose = () =>
    router.push({
      pathname: '/diagnose/[id]',
      params: { id: plant.id, nombre: displayName(plant) },
    });

  const openDetails = () =>
    router.push({ pathname: '/identification/[id]', params: { id: plant.id } });

  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={
          neverChecked ? 'Sacarle una foto para revisarla' : 'Ver su historial'
        }
        // sin diagnósticos no hay historial para ver: va directo a la foto.
        onPress={neverChecked ? diagnose : openDetails}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <IdentificationImage item={plant} style={styles.thumb} iconSize={24} />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {displayName(plant)}
          </Text>
          {status ? (
            <>
              <View
                style={[styles.badge, { backgroundColor: status.background }]}
              >
                <MaterialCommunityIcons
                  name={status.icon}
                  size={13}
                  color={status.text}
                />
                <Text style={[styles.badgeText, { color: status.text }]}>
                  {status.label}
                </Text>
              </View>
              {/* el problema lo escribe la IA y puede ser largo: se corta ese texto, no la fecha. */}
              <View style={styles.detailRow}>
                <Text style={[styles.detail, styles.shrink]} numberOfLines={1}>
                  {status.detail}
                </Text>
                <Text style={styles.detail}> · {status.when}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.detail} numberOfLines={1}>
              {known ? `Sin revisar · ${photoDate}` : photoDate}
            </Text>
          )}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Diagnosticar ${displayName(plant)}`}
        onPress={diagnose}
        hitSlop={6}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <MaterialCommunityIcons
          name="stethoscope"
          size={20}
          color={COLORS.primaryDark}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.85,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
  },
  text: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 3,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailRow: {
    flexDirection: 'row',
    maxWidth: '100%',
  },
  detail: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  shrink: {
    flexShrink: 1,
  },
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primarySoft,
  },
});
