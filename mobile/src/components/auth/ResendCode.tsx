import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { COLORS } from '../../config/constants';

// el servidor pide esperar un minuto entre un correo y otro.
const WAIT_SECONDS = 60;

interface ResendCodeProps {
  onResend: () => Promise<void>;
}

export function ResendCode({ onResend }: ResendCodeProps) {
  // se guarda la hora y no los segundos: la cuenta sigue bien si se va a mirar el correo.
  const [readyAt, setReadyAt] = useState(() => Date.now() + WAIT_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const seconds = Math.max(0, Math.ceil((readyAt - now) / 1000));

  useEffect(() => {
    if (seconds === 0) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [seconds, now]);

  const resend = async () => {
    setSending(true);
    setNotice(null);
    try {
      await onResend();
      setNotice({
        text: 'Te mandamos otro código. El anterior ya no sirve.',
        error: false,
      });
      setNow(Date.now());
      setReadyAt(Date.now() + WAIT_SECONDS * 1000);
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'No pudimos reenviarlo.',
        error: true,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.container}>
      {seconds > 0 ? (
        <Text style={styles.wait}>
          Reenviar código en {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, '0')}
        </Text>
      ) : (
        <Text
          style={styles.link}
          accessibilityRole="button"
          onPress={sending ? undefined : resend}
        >
          {sending ? 'Enviando…' : 'Reenviar código'}
        </Text>
      )}
      {notice && (
        <Text style={notice.error ? styles.error : styles.wait}>
          {notice.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 4,
  },
  wait: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  link: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
    // más alto que el texto, para acertarle con el dedo.
    paddingVertical: 8,
  },
  error: {
    fontSize: 14,
    color: COLORS.error,
    textAlign: 'center',
  },
});
