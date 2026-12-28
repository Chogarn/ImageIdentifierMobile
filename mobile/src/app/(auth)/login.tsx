import { useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, Snackbar } from 'react-native-paper';
import { Link, useRouter } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../config/constants';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { login, resendCode, accountDeleted } = useAuth();
  const router = useRouter();
  const [deletedNotice, setDeletedNotice] = useState(accountDeleted);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [snackVisible, setSnackVisible] = useState(false);

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Completá todos los campos');
      setSnackVisible(true);
      return;
    }

    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      // la cuenta existe pero falta confirmar el correo: se manda otro código. Si no se
      // puede (ej: se mandó uno hace menos de un minuto), sirve el que ya tiene.
      if (err instanceof ApiError && err.status === 403) {
        await resendCode(email.trim()).catch(() => {});
        router.push('/(auth)/verify-email');
        return;
      }
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
      setSnackVisible(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.logo}>🌿</Text>
          <Text style={styles.title}>Plant Identifier</Text>
          <Text style={styles.subtitle}>Identificá plantas con una foto</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>Iniciar sesión</Text>

          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="tu@email.com"
            keyboardType="email-address"
          />

          <Input
            label="Contraseña"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
          />

          <Link
            href={{
              pathname: '/(auth)/forgot-password',
              params: { email: email.trim() },
            }}
            asChild
          >
            <Text style={styles.forgot}>¿Olvidaste tu contraseña?</Text>
          </Link>

          <Button
            onPress={handleSubmit}
            loading={loading}
            disabled={loading}
          >
            Entrar
          </Button>

          <View style={styles.footer}>
            <Text style={styles.footerText}>¿No tenés cuenta? </Text>
            <Link href="/(auth)/register" asChild>
              <Text style={styles.link}>Registrate</Text>
            </Link>
          </View>
        </View>
      </ScrollView>

      <Snackbar
        visible={snackVisible}
        onDismiss={() => setSnackVisible(false)}
        duration={3000}
        style={styles.snackbar}
      >
        {error}
      </Snackbar>
      <Snackbar
        visible={deletedNotice && !snackVisible}
        onDismiss={() => setDeletedNotice(false)}
        duration={5000}
      >
        Tu cuenta y tus datos se borraron
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    fontSize: 48,
    marginBottom: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  form: {
    gap: 16,
  },
  formTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
  },
  footerText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  link: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  forgot: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
    alignSelf: 'flex-end',
    paddingVertical: 4,
  },
  snackbar: {
    backgroundColor: COLORS.error,
  },
});
