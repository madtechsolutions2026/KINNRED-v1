import { Component } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

/**
 * Catches a JavaScript error anywhere in the app and shows it on screen
 * instead of letting a release build close itself (D-098).
 *
 * Without this, any render error or uncaught error in a tap handler ends the
 * app with no message, which leaves nothing to diagnose from a user report.
 * "Try again" remounts the app tree; the message can be screenshotted.
 *
 * Plain colours on purpose: the theme may be what failed.
 */

let reportToGuard = null;

/** Route uncaught errors (tap handlers, timers) to the guard in release builds. */
export function installGlobalErrorHandler() {
  const g = global.ErrorUtils;
  if (!g?.setGlobalHandler) return;
  const original = g.getGlobalHandler?.();
  g.setGlobalHandler((error, isFatal) => {
    if (!__DEV__ && reportToGuard) {
      reportToGuard(error);
      return;
    }
    original?.(error, isFatal);
  });
}

export class CrashGuard extends Component {
  state = { error: null, attempt: 0 };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidMount() {
    reportToGuard = (error) => this.setState({ error });
  }

  componentWillUnmount() {
    reportToGuard = null;
  }

  componentDidCatch(error, info) {
    console.error('CrashGuard caught', error, info?.componentStack);
  }

  render() {
    const { error, attempt } = this.state;
    if (!error) return <View key={attempt} style={styles.fill}>{this.props.children}</View>;

    const message = String(error?.message ?? error).slice(0, 400);
    const where = String(error?.stack ?? '')
      .split('\n')
      .slice(0, 4)
      .join('\n')
      .slice(0, 600);
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The app hit an error. Tap Try again to go back. If it keeps happening, send a
          screenshot of this screen to the Kinnred team.
        </Text>
        <ScrollView style={styles.box}>
          <Text selectable style={styles.code}>
            {message}
            {where ? `\n\n${where}` : ''}
          </Text>
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ error: null, attempt: attempt + 1 })}
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wrap: { flex: 1, backgroundColor: '#FFFFFF', padding: 24, paddingTop: 72, gap: 16 },
  title: { fontSize: 22, fontWeight: '700', color: '#1A1A1A' },
  body: { fontSize: 15, lineHeight: 21, color: '#555555' },
  box: { maxHeight: 260, backgroundColor: '#F3F3F3', borderRadius: 12, padding: 12 },
  code: { fontSize: 12, lineHeight: 17, color: '#B00020', fontFamily: 'monospace' },
  button: {
    backgroundColor: '#1A1A1A',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
