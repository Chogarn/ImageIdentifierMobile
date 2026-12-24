import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { PasswordField } from '../ui/PasswordField';
import { useAuth } from '../../contexts/AuthContext';
import { TOXIC_STYLE } from '../../config/constants';

const DELETED = [
  { icon: 'image-multiple-outline', text: 'Tus fotos e identificaciones' },
  { icon: 'note-text-outline', text: 'Apodos, notas y favoritas' },
  { icon: 'water-outline', text: 'Mi jardín, riegos y avisos' },
  { icon: 'stethoscope', text: 'Diagnósticos de salud' },
  { icon: 'account-outline', text: 'Tu usuario, email y datos' },
] as const;

// confirma con la contraseña. Al terminar, el layout raíz lleva solo al login.
export function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const { deleteAccount } = useAuth();
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = async () => {
    if (!password) {
      setError('Escribí tu contraseña');
      return;
    }
    setDeleting(true);
    setError(undefined);
    try {
      await deleteAccount(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos borrarla.');
      setDeleting(false);
    }
  };

  return (
    <BottomSheet
      title="Borrar mi cuenta"
      subtitle="Se borra para siempre. No se puede deshacer."
      onClose={onClose}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        // con el teclado abierto, el botón responde al primer toque.
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.list}>
          {DELETED.map(({ icon, text }) => (
            <View key={icon} style={styles.row}>
              <MaterialCommunityIcons
                name={icon}
                size={18}
                color={TOXIC_STYLE.text}
              />
              <Text style={styles.rowText}>{text}</Text>
            </View>
          ))}
        </View>
        <PasswordField
          label="Tu contraseña, para confirmar"
          value={password}
          onChangeText={setPassword}
          error={error}
        />
        <Button danger onPress={confirm} loading={deleting}>
          Borrar para siempre
        </Button>
        <Button mode="text" onPress={onClose} disabled={deleting}>
          Cancelar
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
    gap: 10,
  },
  list: {
    backgroundColor: TOXIC_STYLE.background,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowText: {
    fontSize: 14,
    color: TOXIC_STYLE.text,
  },
});
