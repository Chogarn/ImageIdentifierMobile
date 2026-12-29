import { useState } from 'react';
import { Pressable, View, StyleSheet, ScrollView } from 'react-native';
import { Snackbar, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { AuthGuard } from '../../components/auth/AuthGuard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EditProfileSheet } from '../../components/profile/EditProfileSheet';
import { ChangePasswordSheet } from '../../components/profile/ChangePasswordSheet';
import { DeleteAccountSheet } from '../../components/profile/DeleteAccountSheet';
import { AiUsageCard } from '../../components/profile/AiUsageCard';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { PrivacyLink } from '../../components/ui/PrivacyLink';
import { useAiUsage } from '../../hooks/useAiUsage';
import { COLORS } from '../../config/constants';

interface ProfileFieldProps {
  label: string;
  value?: string | null;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  last?: boolean;
}

function ProfileField({ label, value, icon, last }: ProfileFieldProps) {
  return (
    <View style={[styles.field, !last && styles.fieldDivider]}>
      <MaterialCommunityIcons
        name={icon}
        size={22}
        color={COLORS.primary}
        style={styles.fieldIcon}
      />
      <View style={styles.fieldText}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.fieldValue}>{value || 'Sin agregar'}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const { user, logout, setUser } = useAuth();
  const [sheet, setSheet] = useState<'edit' | 'password' | 'delete' | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const insets = useSafeAreaInsets();
  const aiUsage = useAiUsage();
  const fullName = [user?.nombre, user?.apellido].filter(Boolean).join(' ');
  const initial = (user?.nombre || user?.nombreUsuario || '?')
    .charAt(0)
    .toUpperCase();

  return (
    <AuthGuard>
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 16 },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Mi perfil</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Editar perfil"
              onPress={() => setSheet('edit')}
              hitSlop={12}
            >
              <Text style={styles.edit}>Editar</Text>
            </Pressable>
          </View>
          <View style={styles.avatarSection}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <Text style={styles.fullName}>
              {user?.nombreUsuario || fullName}
            </Text>
            {!!fullName && !!user?.nombreUsuario && (
              <Text style={styles.username}>{fullName}</Text>
            )}
          </View>

          {aiUsage && <AiUsageCard usage={aiUsage} />}

          <Card style={styles.card}>
            <ProfileField
              icon="account-outline"
              label="Nombre"
              value={fullName}
            />
            <ProfileField
              icon="email-outline"
              label="Email"
              value={user?.email}
            />
            <ProfileField
              icon="phone-outline"
              label="Teléfono"
              value={user?.telefono}
              last
            />
          </Card>

          <Card style={styles.card} onPress={() => setSheet('password')}>
            <View style={styles.field}>
              <MaterialCommunityIcons
                name="lock-outline"
                size={22}
                color={COLORS.primary}
                style={styles.fieldIcon}
              />
              <Text style={styles.action}>Cambiar contraseña</Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={COLORS.textSecondary}
              />
            </View>
          </Card>

          <Button mode="outlined" danger onPress={logout}>
            Cerrar sesión
          </Button>

          <View style={styles.links}>
            <PrivacyLink />
            <Pressable
              accessibilityRole="button"
              onPress={() => setSheet('delete')}
              hitSlop={8}
            >
              <Text style={styles.deleteAccountText}>Borrar mi cuenta</Text>
            </Pressable>
          </View>
        </ScrollView>
        {sheet === 'edit' && user && (
          <EditProfileSheet
            user={user}
            onClose={() => setSheet(null)}
            onSaved={setUser}
          />
        )}
        {sheet === 'password' && (
          <ChangePasswordSheet
            onClose={() => setSheet(null)}
            onChanged={() => setPasswordChanged(true)}
          />
        )}
        {sheet === 'delete' && (
          <DeleteAccountSheet onClose={() => setSheet(null)} />
        )}
        <Snackbar
          visible={passwordChanged}
          onDismiss={() => setPasswordChanged(false)}
          duration={3000}
        >
          Contraseña cambiada
        </Snackbar>
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  edit: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.primary,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    marginTop: 24,
  },
  deleteAccountText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textDecorationLine: 'underline',
  },
  action: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 28,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarText: {
    fontSize: 34,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  fullName: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  username: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  card: {
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  fieldDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  fieldIcon: {
    width: 24,
  },
  fieldText: {
    flex: 1,
    gap: 2,
  },
  fieldLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  fieldValue: {
    fontSize: 16,
    color: COLORS.textPrimary,
  },
});
