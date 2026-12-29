import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '../ui/Card';
import { remainingText, renewalTime } from '../../services/aiUsage';
import { COLORS } from '../../config/constants';
import type { AiUsage } from '../../types';

// tarjeta de Perfil con las consultas a la IA que quedan hoy.
export function AiUsageCard({ usage }: { usage: AiUsage }) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <MaterialCommunityIcons
          name="leaf"
          size={22}
          color={COLORS.primary}
          style={styles.icon}
        />
        <Text style={styles.title}>{remainingText(usage)}</Text>
      </View>
      {/* decorativa: el número ya está escrito arriba. */}
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${(usage.remaining / usage.limit) * 100}%` },
          ]}
        />
      </View>
      <Text style={styles.detail}>
        Se renuevan {renewalTime(usage.renewsAt)}. Cada identificación o
        diagnóstico usa una, y también cambiar la especie por una parecida.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    padding: 16,
    borderColor: COLORS.primaryLight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  icon: {
    width: 24,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primarySoft,
    overflow: 'hidden',
    marginTop: 12,
    marginBottom: 10,
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  detail: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
});
