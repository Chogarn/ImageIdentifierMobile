import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { apiClient } from '../../services/api';
import { COLORS } from '../../config/constants';
import type { User } from '../../types';

interface EditProfileSheetProps {
  user: User;
  onClose: () => void;
  onSaved: (user: User) => void;
}

// nombre, apellido y teléfono. Los topes son los que valida el backend (update-profile.dto.ts).
export function EditProfileSheet({
  user,
  onClose,
  onSaved,
}: EditProfileSheetProps) {
  const [nombre, setNombre] = useState(user.nombre);
  const [apellido, setApellido] = useState(user.apellido);
  const [telefono, setTelefono] = useState(user.telefono ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!nombre.trim() || !apellido.trim()) {
      setError('El nombre y el apellido no pueden quedar vacíos.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await apiClient<User>('/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ nombre, apellido, telefono }),
        }),
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardarlo.');
      setSaving(false);
    }
  };

  return (
    <BottomSheet title="Editar perfil" onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        // con el teclado abierto, "Guardar" responde al primer toque.
        keyboardShouldPersistTaps="handled"
      >
        <Input
          label="Nombre"
          value={nombre}
          onChangeText={setNombre}
          maxLength={50}
        />
        <Input
          label="Apellido"
          value={apellido}
          onChangeText={setApellido}
          maxLength={50}
        />
        <Input
          label="Teléfono (opcional)"
          value={telefono}
          onChangeText={setTelefono}
          keyboardType="phone-pad"
          maxLength={30}
        />
        <Text style={styles.hint}>
          El usuario y el email no se pueden cambiar.
        </Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button onPress={save} loading={saving}>
          Guardar
        </Button>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  content: {
    paddingTop: 14,
    gap: 12,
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
