import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from './AppText';
import { ImpactFeedbackStyle, impactAsync } from '@/lib/haptics';
import { gradients, palette } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

export const APP_TABS = [
  { name: 'grid', label: 'Grid', icon: 'grid-outline', activeIcon: 'grid' },
  { name: 'pings', label: 'Pings', icon: 'mail-outline', activeIcon: 'mail' },
  { name: 'circles', label: 'Circles', icon: 'people-outline', activeIcon: 'people' },
  { name: 'myspace', label: 'Myspace', icon: 'person-outline', activeIcon: 'person' },
];

const PAD = 8;
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

/**
 * The floating tab bar (D-091). The active tab sits on the brand-gradient
 * pill, which slides to whichever tab you tap; the icon fills in and gives a
 * small bounce. The gradient is clipped by its own rounded container, so it
 * is never drawn as a square on Android.
 */
export function FloatingNavigation({ active, onNavigate, badges = {} }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [barW, setBarW] = useState(0);
  const index = Math.max(
    0,
    APP_TABS.findIndex((t) => t.name === active),
  );
  const itemW = barW > 0 ? (barW - PAD * 2) / APP_TABS.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    if (itemW > 0) x.value = withSpring(PAD + index * itemW, SPRING);
    // x is a stable shared value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, itemW]);

  const pillStyle = useAnimatedStyle(() => ({
    width: itemW,
    transform: [{ translateX: x.value }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[styles.position, { bottom: Math.max(insets.bottom, 16) }]}
    >
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
        style={[styles.bar, { backgroundColor: colors.bgElevated, borderColor: colors.border }]}
      >
        {itemW > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.pillTrack, pillStyle]}>
            <View style={styles.pillClip}>
              <LinearGradient
                colors={gradients.brand}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            </View>
          </Animated.View>
        ) : null}

        {APP_TABS.map((t) => (
          <Tab
            key={t.name}
            tab={t}
            selected={active === t.name}
            badge={badges[t.name] ?? 0}
            onPress={() => {
              if (active !== t.name) void impactAsync(ImpactFeedbackStyle.Light);
              onNavigate(t.name);
            }}
          />
        ))}
      </View>
    </View>
  );
}

function Tab({ tab, selected, badge, onPress }) {
  const { colors } = useTheme();
  const bounce = useSharedValue(1);

  useEffect(() => {
    if (selected) {
      bounce.value = withSequence(
        withTiming(0.82, { duration: 90 }),
        withSpring(1, { damping: 7, stiffness: 260 }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const tint = selected ? '#FFFFFF' : colors.textMuted;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={styles.item}
    >
      <Animated.View style={iconStyle}>
        <Ionicons name={selected ? tab.activeIcon : tab.icon} size={21} color={tint} />
        {badge > 0 && (
          <View
            style={[
              styles.badge,
              {
                backgroundColor: selected ? '#FFFFFF' : colors.heart,
                borderColor: selected ? palette.rose : colors.bgElevated,
              },
            ]}
          >
            <AppText style={[styles.badgeText, { color: selected ? palette.rose : '#FFFFFF' }]}>
              {badge > 9 ? '9+' : badge}
            </AppText>
          </View>
        )}
      </Animated.View>
      <AppText style={[styles.label, { color: tint, fontWeight: selected ? '700' : '500' }]}>
        {tab.label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 16, right: 16 },
  bar: {
    height: 70,
    borderRadius: 35,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: PAD,
    shadowColor: palette.brown,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 8,
  },
  pillTrack: {
    position: 'absolute',
    left: 0,
    top: 7,
    bottom: 7,
    paddingHorizontal: 4,
  },
  pillClip: { flex: 1, borderRadius: 999, overflow: 'hidden' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: 56 },
  label: { fontSize: 11, lineHeight: 14 },
  badge: {
    position: 'absolute',
    right: -9,
    top: -5,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 8, lineHeight: 10, fontWeight: '700' },
});
