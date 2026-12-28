import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from 'react-native-paper';
import { COLORS } from '../../config/constants';

export const CODE_LENGTH = 6;

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  error?: string;
}

// seis casillas con un solo campo invisible encima: así andan pegar, borrar y el código que
// sugiere el teclado.
export function CodeInput({ value, onChange, error }: CodeInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <View>
        <View style={styles.boxes} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <View
              key={i}
              style={[
                styles.box,
                focused && i === value.length && styles.active,
                !!error && styles.boxError,
              ]}
            >
              <Text style={styles.digit}>{value[i] ?? ''}</Text>
            </View>
          ))}
        </View>
        <TextInput
          value={value}
          // sin maxLength: cortaría un código pegado con espacios antes de limpiarlo.
          onChangeText={(text) =>
            onChange(text.replace(/\D/g, '').slice(0, CODE_LENGTH))
          }
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          caretHidden
          accessibilityLabel="Código de 6 números"
          style={styles.input}
        />
      </View>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 8,
  },
  boxes: {
    flexDirection: 'row',
    gap: 8,
  },
  box: {
    flex: 1,
    height: 56,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  boxError: {
    borderColor: COLORS.error,
  },
  digit: {
    fontSize: 24,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  // casi invisible, pero no del todo: con opacity 0, iOS no le pasa los toques. El color
  // 'transparent' no sirve: Android lo ignora y dibuja el texto en negro.
  input: {
    ...StyleSheet.absoluteFill,
    color: COLORS.background,
    opacity: 0.02,
  },
  error: {
    fontSize: 13,
    color: COLORS.error,
  },
});
