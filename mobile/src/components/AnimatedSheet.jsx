import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { KeyboardAware } from './KeyboardAware';
import { useTheme } from '@/theme/theme';

const OPEN_SPRING = { damping: 26, stiffness: 260, mass: 0.9 };
const CLOSE_MS = 220;
const BACKDROP_OPACITY = 0.5;

/**
 * Every bottom popup in the app (ping, report, filters, post, country…).
 *
 * Why not <Modal animationType="slide">: that slides the dark backdrop up
 * together with the sheet, which reads as a grey slab moving. Here the
 * backdrop fades while the sheet glides up on a soft spring, can be swiped
 * down from the handle, and animates out before it unmounts.
 *
 * The sheet renders the drag handle; children are the content only.
 * `fullHeight` makes it fill the screen (lists like the country picker).
 */
export function AnimatedSheet({ visible, onClose, children, fullHeight = false, style }) {
  const { colors } = useTheme();
  const { height: screenHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(screenHeight);
  const backdrop = useSharedValue(0);
  const sheetHeight = useSharedValue(screenHeight);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      translateY.value = sheetHeight.value || screenHeight;
      backdrop.value = withTiming(BACKDROP_OPACITY, {
        duration: 240,
        easing: Easing.out(Easing.quad),
      });
      translateY.value = withSpring(0, OPEN_SPRING);
    } else if (mounted) {
      backdrop.value = withTiming(0, { duration: CLOSE_MS });
      translateY.value = withTiming(
        sheetHeight.value || screenHeight,
        { duration: CLOSE_MS, easing: Easing.in(Easing.quad) },
        (finished) => {
          if (finished) runOnJS(setMounted)(false);
        },
      );
    }
    // Shared values are stable refs; only visibility drives the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Swipe down on the handle to dismiss: past a third of the sheet, or a fast
  // flick, closes it; otherwise it springs back.
  const pan = Gesture.Pan()
    .activeOffsetY(6)
    .onUpdate((e) => {
      translateY.value = Math.max(0, e.translationY);
      backdrop.value =
        BACKDROP_OPACITY * (1 - Math.min(1, translateY.value / (sheetHeight.value || 1)));
    })
    .onEnd((e) => {
      if (translateY.value > sheetHeight.value / 3 || e.velocityY > 900) {
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, OPEN_SPRING);
        backdrop.value = withTiming(BACKDROP_OPACITY, { duration: 160 });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.flex}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <KeyboardAware style={styles.bottom}>
          <Animated.View
            onLayout={(e) => {
              sheetHeight.value = e.nativeEvent.layout.height;
            }}
            style={[
              styles.sheet,
              { backgroundColor: colors.bgElevated },
              fullHeight && styles.full,
              style,
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View
                style={styles.handleArea}
                accessibilityRole="adjustable"
                accessibilityLabel="Drag down to close"
              >
                <View style={[styles.grip, { backgroundColor: colors.border }]} />
              </View>
            </GestureDetector>
            {children}
          </Animated.View>
        </KeyboardAware>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { backgroundColor: '#000' },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 24,
  },
  full: { height: '92%' },
  handleArea: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  grip: { width: 40, height: 4, borderRadius: 2 },
});
