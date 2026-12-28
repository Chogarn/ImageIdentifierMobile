import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/api';
import { AuthScreen } from '../../components/auth/AuthScreen';
import { CODE_LENGTH, CodeInput } from '../../components/auth/CodeInput';
import { ResendCode } from '../../components/auth/ResendCode';
import { Button } from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/PasswordField';
import { COLORS } from '../../config/constants';

type Field = 'codigo' | 'nueva' | 'repetida' | 'general';

export default function ResetPasswordScreen() {
  const { forgotPassword, resetPassword } = useAuth();
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ field: Field; text: string } | null>(
    null,
  );

  if (!email) return <Redirect href="/(auth)/forgot-password" />;

  const errorFor = (field: Field) =>
    error?.field === field ? error.text : undefined;

  const submit = async () => {
    if (code.length < CODE_LENGTH) {
      setError({ field: 'codigo', text: 'Escribí los 6 números' });
      return;
    }
    // mismos límites que valida el backend (ResetPasswordDto).
    if (nueva.length < 8 || nueva.length > 72) {
      setError({ field: 'nueva', text: 'Tiene que tener entre 8 y 72 caracteres' });
      return;
    }
    if (nueva !== repetida) {
      setError({ field: 'repetida', text: 'Las contraseñas no coinciden' });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // al entrar, el layout raíz lleva a Inicio.
      await resetPassword(email, code, nueva);
    } catch (err) {
      setError({
        // 400 = el código está mal o venció: lo demás ya se revisó acá.
        field:
          err instanceof ApiError && err.status === 400 ? 'codigo' : 'general',
        text: err instanceof Error ? err.message : 'No pudimos cambiarla.',
      });
      setLoading(false);
    }
  };

  return (
    <AuthScreen title="Elegí una contraseña nueva" onBack={() => router.back()}>
      <Text style={styles.text}>
        Si <Text style={styles.email}>{email}</Text> tiene una cuenta, te llegó
        un código de 6 números. Si no lo ves, mirá en spam.
      </Text>
      <CodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          setError(null);
        }}
        error={errorFor('codigo')}
      />
      <ResendCode onResend={() => forgotPassword(email)} />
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
      <Button onPress={submit} loading={loading}>
        Cambiar y entrar
      </Button>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  text: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  email: {
    fontWeight: '700',
    color: COLORS.textPrimary,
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
