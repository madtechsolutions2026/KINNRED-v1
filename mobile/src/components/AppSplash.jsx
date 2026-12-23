import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { KinnredMark } from './KinnredMark';
import { fontFamily, gradients } from '@/theme/tokens';

const MIN_SHOW_MS = 1200;

/**
 * Full-screen brand splash (D-091): the warm gradient, the rings mark rippling
 * out, and the wordmark, covering the app while it signs in and loads. When
 * `ready` turns true (and it has shown for at least MIN_SHOW_MS) it zooms
 * gently and fades away, then unmounts.
 */
export function AppSplash({ ready }) {
  const [gone, setGone] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const mark = useSharedValue(0.6);
  const markOpacity = useSharedValue(0);
  const word = useSharedValue(0);
  const ripple = useSharedValue(0);
  const cover = useSharedValue(1);

  useEffect(() => {
    markOpacity.value = withTiming(1, { duration: 380 });
    mark.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.back(1.6)) });
    word.value = withDelay(280, withTiming(1, { duration: 520 }));
    ripple.value = withDelay(
      400,
      withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false),
    );
    const t = setTimeout(() => setMinDone(true), MIN_SHOW_MS);
    return () => clearTimeout(t);
    // shared values are stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !minDone) return;
    mark.value = withSequence(
      withTiming(1.08, { duration: 160 }),
      withTiming(1.5, { duration: 340 }),
    );
    cover.value = withDelay(
      120,
      withTiming(0, { duration: 380 }, (done) => {
        if (done) runOnJS(setGone)(true);
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, minDone]);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: markOpacity.value,
    transform: [{ scale: mark.value }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.value,
    transform: [{ translateY: (1 - word.value) * 14 }],
  }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: (1 - ripple.value) * 0.45,
    transform: [{ scale: 1 + ripple.value * 1.6 }],
  }));

  if (gone) return null;
  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[styles.fill, coverStyle]}>
      <LinearGradient
        colors={gradients.vivid}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.fill}
      >
        <Animated.View style={[styles.ripple, rippleStyle]} />
        <Animated.View style={markStyle}>
          <KinnredMark size={112} color="#FFFFFF" weight={5} />
        </Animated.View>
        <Animated.Text style={[styles.word, wordStyle]}>kinnred</Animated.Text>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ripple: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  word: {
    marginTop: 26,
    fontFamily: fontFamily.display,
    fontSize: 40,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
