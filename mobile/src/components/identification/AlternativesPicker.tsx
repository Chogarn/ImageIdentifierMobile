import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AiError } from './AiError';
import { apiClient } from '../../services/api';
import { isUnsure } from '../../services/names';
import { COLORS, TIPO_STYLE } from '../../config/constants';
import type { Identification } from '../../types';

interface AlternativesPickerProps {
  item: Identification;
  // se llama con la identificación actualizada después de elegir otra especie.
  onChange: (item: Identification) => void;
}

// botón "¿No es esta?" que despliega las otras especies posibles. Tocar una la vuelve la
// principal (el backend trae su ficha; si ya la tenía, no gasta una llamada a la IA).
export function AlternativesPicker({ item, onChange }: AlternativesPickerProps) {
  // con dudas arranca abierto: elegir entre las opciones es lo primero que hay que hacer.
  const unsure = isUnsure(item);
  const [open, setOpen] = useState(unsure);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const alternativas = item.alternativas ?? [];
  const tipo = TIPO_STYLE[item.tipo] ?? TIPO_STYLE.desconocido;

  if (alternativas.length === 0) return null;

  const toggle = () => {
    // anima el despliegue: React Native recalcula el layout con una transición suave.
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((value) => !value);
  };

  const choose = async (index: number) => {
    setChoosing(index);
    setError(null);
    try {
      const updated = await apiClient<Identification>(
        `/identification/${item.id}/alternatives/${index}`,
        { method: 'POST' },
      );
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setOpen(false);
      onChange(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err : new Error('No pudimos cambiar la especie.'),
      );
    } finally {
      setChoosing(null);
    }
  };

  const confirmChoose = (index: number) => {
    const alt = alternativas[index];
    Alert.alert(
      `¿Es ${alt.nombreComun}?`,
      'Vamos a actualizar la ficha con la información de esta especie.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sí, es esta', onPress: () => choose(index) },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={styles.header}
      >
        <MaterialCommunityIcons
          name="help-circle-outline"
          size={22}
          color={COLORS.primary}
        />
        <View style={styles.headerText}>
          <Text style={styles.title}>
            {unsure ? '¿Es alguna de estas?' : '¿No es esta?'}
          </Text>
          <Text style={styles.subtitle}>
            {alternativas.length === 1
              ? '1 opción parecida'
              : `${alternativas.length} opciones parecidas`}
          </Text>
        </View>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={22}
          color={COLORS.textSecondary}
        />
      </Pressable>

      {open && (
        <View style={styles.list}>
          {alternativas.map((alt, index) => (
            <Pressable
              key={alt.nombreCientifico}
              accessibilityRole="button"
              accessibilityLabel={`Elegir ${alt.nombreComun}`}
              disabled={choosing !== null}
              onPress={() => confirmChoose(index)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={[styles.thumb, { backgroundColor: tipo.soft }]}>
                <MaterialCommunityIcons
                  name={tipo.icon}
                  size={18}
                  color={tipo.text}
                />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowName}>{alt.nombreComun}</Text>
                <Text style={styles.rowSci}>{alt.nombreCientifico}</Text>
                {!!alt.diferencia && (
                  <Text style={styles.rowDiff}>{alt.diferencia}</Text>
                )}
              </View>
              {choosing === index ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={COLORS.textSecondary}
                />
              )}
            </Pressable>
          ))}
          <Text style={styles.hint}>Tocá una opción si creés que es esa.</Text>
        </View>
      )}

      {error && (
        <View style={styles.error}>
          <AiError error={error} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  list: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  rowPressed: {
    backgroundColor: COLORS.primarySoft,
  },
  thumb: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  rowSci: {
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
  },
  rowDiff: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  hint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    paddingHorizontal: 4,
  },
  error: {
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
});
