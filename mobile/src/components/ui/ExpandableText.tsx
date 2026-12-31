import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { COLORS } from '../../config/constants';

const MAX_LINES = 4;

// texto que se corta en 4 líneas con un "Ver más". Si pasa por una sola línea se muestra
// entero: el botón ocuparía lo mismo que lo que esconde.
export function ExpandableText({ children }: { children: string }) {
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.container}>
      <Text
        style={styles.text}
        // la primera vez va sin límite, para contar cuántas líneas ocupa.
        numberOfLines={long && !open ? MAX_LINES : undefined}
        onTextLayout={({ nativeEvent }) => {
          if (nativeEvent.lines.length > MAX_LINES + 1) setLong(true);
        }}
      >
        {children}
      </Text>
      {long && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          hitSlop={10}
          style={styles.more}
        >
          <Text style={styles.moreText}>{open ? 'Ver menos' : 'Ver más'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
  },
  text: {
    fontSize: 15,
    lineHeight: 23,
    color: COLORS.textPrimary,
  },
  more: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  moreText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
