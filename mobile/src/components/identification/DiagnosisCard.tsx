import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { IdentificationImage } from './IdentificationImage';
import { formatDate } from '../../hooks/useIdentifications';
import { COLORS } from '../../config/constants';
import type { Diagnosis } from '../../types';

const ESTADO = {
  sana: {
    icon: 'heart-pulse',
    title: 'Se ve sana',
    background: '#EAF3DE',
    text: '#27500A',
  },
  problema: {
    icon: 'stethoscope',
    title: '',
    background: '#FAEEDA',
    text: '#633806',
  },
  no_determinado: {
    icon: 'image-off-outline',
    title: 'No se pudo evaluar con esta foto',
    background: '#F1EFE8',
    text: '#444441',
  },
} as const;

const URGENCIA = {
  baja: { label: 'Urgencia baja', background: '#EAF3DE', text: '#27500A' },
  media: { label: 'Actuá esta semana', background: '#FAEEDA', text: '#633806' },
  alta: { label: 'Urgente', background: '#FCEBEB', text: '#791F1F' },
} as const;

interface DiagnosisCardProps {
  diagnosis: Diagnosis;
  // foto recién sacada (todavía en el teléfono); si no hay, se pide al backend.
  localImageUri?: string;
}

export function DiagnosisCard({ diagnosis, localImageUri }: DiagnosisCardProps) {
  const estado = ESTADO[diagnosis.estado] ?? ESTADO.no_determinado;
  const urgencia = URGENCIA[diagnosis.urgencia];
  const hasProblem = diagnosis.estado === 'problema';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {localImageUri ? (
          <Image
            source={{ uri: localImageUri }}
            style={styles.thumb}
            contentFit="cover"
          />
        ) : (
          <IdentificationImage
            item={{
              id: diagnosis.id,
              tipo: 'planta',
              imageFile: diagnosis.imageFile,
            }}
            imagePath={`/identification/diagnoses/${diagnosis.id}/image`}
            style={styles.thumb}
            iconSize={24}
          />
        )}
        <View style={styles.headerText}>
          <Text style={styles.date}>{formatDate(diagnosis.createdAt)}</Text>
          <View style={[styles.status, { backgroundColor: estado.background }]}>
            <MaterialCommunityIcons
              name={estado.icon}
              size={16}
              color={estado.text}
            />
            <Text
              style={[styles.statusText, { color: estado.text }]}
              numberOfLines={2}
            >
              {hasProblem ? diagnosis.problema : estado.title}
            </Text>
          </View>
          {hasProblem && urgencia && (
            <View
              style={[styles.urgency, { backgroundColor: urgencia.background }]}
            >
              <Text style={[styles.urgencyText, { color: urgencia.text }]}>
                {urgencia.label}
              </Text>
            </View>
          )}
        </View>
      </View>

      {hasProblem && (
        <View style={styles.block}>
          <Text style={styles.label}>Causa probable</Text>
          <Text style={styles.body}>{diagnosis.causa}</Text>
        </View>
      )}

      {diagnosis.estado !== 'sana' && (
        <View style={styles.block}>
          <Text style={styles.label}>
            {hasProblem ? 'Qué hacer' : 'Cómo sacar una mejor foto'}
          </Text>
          <Text style={styles.body}>{diagnosis.tratamiento}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    gap: 12,
    backgroundColor: COLORS.surface,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
  },
  headerText: {
    flex: 1,
    gap: 6,
    alignItems: 'flex-start',
  },
  date: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    maxWidth: '100%',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  urgency: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  urgencyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  block: {
    gap: 2,
  },
  label: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
});
