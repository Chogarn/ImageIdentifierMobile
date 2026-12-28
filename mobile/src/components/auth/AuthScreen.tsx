import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../config/constants';

interface AuthScreenProps {
  title: string;
  icon?: string;
  onBack: () => void;
  children: ReactNode;
}

// base de las pantallas del código y de recuperar la contraseña: flecha, ícono y título.
export function AuthScreen({ title, icon, onBack, children }: AuthScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <IconButton
        icon="arrow-left"
        iconColor={COLORS.textPrimary}
        accessibilityLabel="Volver"
        onPress={onBack}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 40 },
        ]}
        // con el teclado abierto, el botón responde al primer toque.
        keyboardShouldPersistTaps="handled"
      >
        {icon && (
          <View style={styles.icon}>
            <Icon source={icon} size={30} color={COLORS.primary} />
          </View>
        )}
        <Text style={styles.title}>{title}</Text>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 16,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
});
