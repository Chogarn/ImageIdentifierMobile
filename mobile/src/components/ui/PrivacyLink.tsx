import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { openBrowserAsync } from 'expo-web-browser';
import { API_URL, COLORS } from '../../config/constants';

// abre la política de privacidad, que es una página del backend, sin salir de la app.
export function PrivacyLink() {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => {
        openBrowserAsync(`${API_URL}/privacidad`).catch(() => {});
      }}
      style={styles.link}
    >
      Privacidad
    </Text>
  );
}

const styles = StyleSheet.create({
  link: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textDecorationLine: 'underline',
  },
});
