import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { AuthScreen } from '../../components/auth/AuthScreen';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { COLORS } from '../../config/constants';

export default function ForgotPasswordScreen() {
  const { forgotPassword } = useAuth();
  const router = useRouter();
  // lo que ya se había escrito en el login.
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const address = email.trim();
    if (!address) {
      setError('Escribí tu correo');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await forgotPassword(address);
      router.push({
        pathname: '/(auth)/reset-password',
        params: { email: address },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos mandarlo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      title="Recuperar contraseña"
      icon="lock-outline"
      onBack={() => router.back()}
    >
      <Text style={styles.text}>
        Escribí el correo de tu cuenta y te mandamos un código para elegir una
        nueva.
      </Text>
      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="tu@email.com"
        keyboardType="email-address"
        error={error}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Button onPress={submit} loading={loading}>
        Enviar código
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
  error: {
    fontSize: 13,
    color: COLORS.error,
  },
});
