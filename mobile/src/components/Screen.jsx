import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { KeyboardAware } from './KeyboardAware';

/**
 * Standard screen shell: safe-area background, keyboard avoidance, and a
 * consistent horizontal gutter. Every route renders inside one of these.
 */
export function Screen({
  children,
  scroll = false,
  edges = ['top', 'bottom'],
  contentStyle,
  gutter = spacing[6],
}) {
  const { colors } = useTheme();
  const body = (
    <View style={[styles.body, { paddingHorizontal: gutter }, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAware
        style={styles.flex}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
          >
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  body: { flex: 1 },
  scrollContent: { flexGrow: 1 },
});
