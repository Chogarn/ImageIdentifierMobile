import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { apiClient } from '../../services/api';
import { syncReminders } from '../../services/reminders';
import { COLORS } from '../../config/constants';
import type { GardenPlant, Identification } from '../../types';

// los mismos topes que valida el backend (update-identification.dto.ts).
const MAX_APODO = 40;
const MAX_NOTAS = 500;

interface NotesSheetProps {
  item: Identification;
  onClose: () => void;
  onSaved: (item: Identification) => void;
}

// apodo y notas de una planta o un animal. Dejar un campo vacío lo borra.
export function NotesSheet({ item, onClose, onSaved }: NotesSheetProps) {
  const [apodo, setApodo] = useState(item.apodo ?? '');
  const [notas, setNotas] = useState(item.notas ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await apiClient<Identification>(
        `/identification/${item.id}`,
        { method: 'PATCH', body: JSON.stringify({ apodo, notas }) },
      );
      // los avisos de riego ya programados tienen el nombre anterior.
      if (item.tipo === 'planta' && updated.apodo !== item.apodo) {
        apiClient<GardenPlant[]>('/garden')
          .then(syncReminders)
          .catch(() => {});
      }
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardarlo.');
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      title="Apodo y notas"
      subtitle={item.nombreComun}
      onClose={onClose}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        // con el teclado abierto, "Guardar" responde al primer toque.
        keyboardShouldPersistTaps="handled"
      >
        <Input
          label="Apodo"
          value={apodo}
          onChangeText={setApodo}
          placeholder={
            item.tipo === 'planta' ? 'Ej: La del balcón' : 'Ej: El de la plaza'
          }
          maxLength={MAX_APODO}
        />
        <Text style={styles.count}>
          {apodo.length} / {MAX_APODO}
        </Text>
        <Input
          label="Notas"
          value={notas}
          onChangeText={setNotas}
          placeholder="Lo que quieras recordar"
          multiline
          minHeight={110}
          maxLength={MAX_NOTAS}
        />
        <Text style={styles.count}>
          {notas.length} / {MAX_NOTAS}
        </Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button onPress={save} loading={saving} disabled={saving}>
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
  },
  count: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'right',
    marginTop: 4,
    marginBottom: 10,
  },
  error: {
    fontSize: 13,
    color: COLORS.error,
    marginBottom: 10,
  },
});
