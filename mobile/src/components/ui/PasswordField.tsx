import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { Input } from './Input';
import { COLORS } from '../../config/constants';

interface PasswordFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  hint?: string;
}

// contraseña con ojito, y debajo el error o una ayuda.
export function PasswordField({ error, hint, ...input }: PasswordFieldProps) {
  return (
    <View style={styles.field}>
      <Input {...input} secureTextEntry error={error} />
      {(error || hint) && (
        <Text style={error ? styles.error : styles.hint}>{error ?? hint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 4,
  },
  hint: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  error: {
    fontSize: 13,
    color: COLORS.error,
  },
});
