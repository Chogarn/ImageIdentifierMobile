import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { Redirect, useRouter } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { AuthScreen } from '../../components/auth/AuthScreen';
import { CODE_LENGTH, CodeInput } from '../../components/auth/CodeInput';
import { ResendCode } from '../../components/auth/ResendCode';
import { Button } from '../../components/ui/Button';
import { COLORS } from '../../config/constants';

export default function VerifyEmailScreen() {
  const { pendingSignup, isAuthenticated, verifyEmail, resendCode } = useAuth();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // sin los datos del registro no hay qué confirmar (ej: la app se reinició acá).
  if (!pendingSignup) {
    // recién confirmado: el layout raíz ya está llevando a Inicio.
    return isAuthenticated ? null : <Redirect href="/(auth)/login" />;
  }

  const submit = async () => {
    if (code.length < CODE_LENGTH) {
      setError('Escribí los 6 números');
      return;
    }

    setLoading(true);
    setError('');
    try {
      // al entrar, el layout raíz lleva a Inicio.
      await verifyEmail(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos confirmarlo.');
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      title="Confirmá tu correo"
      icon="email-outline"
      onBack={() => router.back()}
    >
      <Text style={styles.text}>
        Te mandamos un código de 6 números a{'\n'}
        <Text style={styles.email}>{pendingSignup.email}</Text>
      </Text>
      <CodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          setError('');
        }}
        error={error}
      />
      <Button onPress={submit} loading={loading}>
        Confirmar
      </Button>
      <ResendCode onResend={() => resendCode(pendingSignup.email)} />
      <Text style={styles.text}>
        Vence en 15 minutos. Si no lo ves, mirá en spam. Si ya tenías una cuenta con
        este correo, te llega un aviso en vez del código.
      </Text>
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
});
