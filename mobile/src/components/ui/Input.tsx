import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { TextInput } from 'react-native-paper';
import { COLORS } from '../../config/constants';

interface InputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  error?: string;
  disabled?: boolean;
  multiline?: boolean;
  maxLength?: number;
  // alto mínimo del texto, para los campos de varias líneas.
  minHeight?: number;
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  error,
  disabled = false,
  multiline = false,
  maxLength,
  minHeight,
}: InputProps) {
  // en campos de contraseña, el ojito alterna entre ocultar y mostrar el texto.
  const [hidden, setHidden] = useState(true);

  return (
    <TextInput
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      secureTextEntry={secureTextEntry && hidden}
      right={
        secureTextEntry ? (
          <TextInput.Icon
            icon={hidden ? 'eye' : 'eye-off'}
            color={COLORS.textSecondary}
            onPress={() => setHidden((h) => !h)}
            forceTextInputFocus={false}
          />
        ) : undefined
      }
      keyboardType={keyboardType}
      // el teclado no pone mayúscula sola en emails ni contraseñas.
      autoCapitalize={
        secureTextEntry || keyboardType === 'email-address'
          ? 'none'
          : undefined
      }
      disabled={disabled}
      multiline={multiline}
      maxLength={maxLength}
      error={!!error}
      mode="outlined"
      outlineColor={COLORS.border}
      activeOutlineColor={COLORS.primary}
      textColor={COLORS.textPrimary}
      style={styles.input}
      contentStyle={[styles.content, minHeight != null && { minHeight }]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: COLORS.surface,
    fontSize: 15,
  },
  content: {
    minHeight: 20,
  },
});
