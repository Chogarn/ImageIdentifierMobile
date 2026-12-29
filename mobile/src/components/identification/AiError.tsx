import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiError } from '../../services/api';
import { renewalTime } from '../../services/aiUsage';
import { COLORS, NOTICE_STYLE } from '../../config/constants';

// true si se acabaron las consultas del día (no si fueron muchas en un minuto).
export function isDailyLimit(error: Error | null): boolean {
  return error instanceof ApiError && !!error.aiLimit;
}

// por qué no se pudo consultar a la IA. Si se acabaron las consultas del día es un recuadro
// con la hora en que se renuevan; cualquier otro error, una línea roja.
export function AiError({ error }: { error: Error }) {
  const limit = error instanceof ApiError ? error.aiLimit : undefined;
  if (!limit) return <Text style={styles.error}>{error.message}</Text>;

  return (
    <View style={styles.box} accessibilityRole="alert">
      <MaterialCommunityIcons
        name="clock-outline"
        size={22}
        color={NOTICE_STYLE.text}
      />
      <View style={styles.text}>
        <Text style={styles.title}>{limit.reason}</Text>
        <Text style={styles.detail}>
          Vas a poder consultar de nuevo {renewalTime(limit.renewsAt)}. Tu
          colección y tu jardín siguen funcionando.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    color: COLORS.error,
    textAlign: 'center',
  },
  box: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: NOTICE_STYLE.background,
  },
  text: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: NOTICE_STYLE.text,
  },
  detail: {
    fontSize: 14,
    lineHeight: 20,
    color: NOTICE_STYLE.text,
  },
});
