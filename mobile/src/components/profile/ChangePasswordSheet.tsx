import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/api';
import { COLORS } from '../../config/constants';

type Field = 'actual' | 'nueva' | 'repetida' | 'general';

interface ChangePasswordSheetProps {
  onClose: () => void;
  onChanged: () => void;
}

// pide la contraseña actual para que nadie la cambie con el celular desbloqueado.
export function ChangePasswordSheet({
  onClose,
  onChanged,
}: ChangePasswordSheetProps) {
  const { changePassword } = useAuth();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ field: Field; text: string } | null>(
    null,
  );

  const errorFor = (field: Field) =>
    error?.field === field ? error.text : undefined;

  const save = async () => {
    if (!actual) {
      setError({ field: 'actual', text: 'Escribí tu contraseña actual' });
      return;
    }
    // mismos límites que valida el backend (change-password.dto.ts).
    if (nueva.length < 8 || nueva.length > 72) {
      setError({ field: 'nueva', text: 'Tiene que tener entre 8 y 72 caracteres' });
      return;
    }
    if (nueva !== repetida) {
      setError({ field: 'repetida', text: 'Las contraseñas no coinciden' });
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await changePassword(actual, nueva);
      onChanged();
      onClose();
    } catch (err) {
      setError({
        // 403 = la contraseña actual está mal.
        field:
          err instanceof ApiError && err.status === 403 ? 'actual' : 'general',
        text: err instanceof Error ? err.message : 'No pudimos cambiarla.',
      });
      setSaving(false);
    }
  };

  return (
    <BottomSheet title="Cambiar contraseña" onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        // con el teclado abierto, el botón responde al primer toque.
        keyboardShouldPersistTaps="handled"
      >
        <PasswordField
          label="Contraseña actual"
          value={actual}
          onChangeText={setActual}
          error={errorFor('actual')}
        />
        <PasswordField
          label="Contraseña nueva"
          value={nueva}
          onChangeText={setNueva}
          error={errorFor('nueva')}
          hint="Mínimo 8 caracteres"
        />
        <PasswordField
          label="Repetí la nueva"
          value={repetida}
          onChangeText={setRepetida}
          error={errorFor('repetida')}
        />
        <Text style={styles.hint}>
          Se va a cerrar la sesión en tus otros celulares.
        </Text>
        {errorFor('general') && (
          <Text style={styles.error}>{errorFor('general')}</Text>
        )}
        <Button onPress={save} loading={saving}>
          Cambiar contraseña
        </Button>
      </ScrollView>
    </BottomSheet>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  hint?: string;
}

function PasswordField({ error, hint, ...input }: PasswordFieldProps) {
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
  scroll: {
    flexGrow: 0,
  },
  content: {
    paddingTop: 14,
    gap: 8,
  },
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
