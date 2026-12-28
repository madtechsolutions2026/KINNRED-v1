import { Image, StyleSheet, View } from 'react-native';

const MARK = require('../../assets/kinnred-mark.png');

/**
 * The Kinnred logo: the four-point spark from the app icon, cut out of
 * assets/android-icon-foreground.png and tinted to any colour.
 * `filled={false}` shows it lighter (an "off" state, e.g. not liked yet).
 * `weight` is accepted for older call sites and ignored.
 */
export function KinnredMark({ size = 24, color = '#FFFFFF', filled = true }) {
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Image
        source={MARK}
        resizeMode="contain"
        style={{ width: size, height: size, tintColor: color, opacity: filled ? 1 : 0.55 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
