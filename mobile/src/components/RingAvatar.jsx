import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from './AppText';
import { Img as Image } from './Img';
import { gradients, palette } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

const RING = gradients.brand;

function initials(name) {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * A round profile picture, optionally inside the warm Kinnred gradient ring
 * (Instagram-style). Falls back to soft initials when there is no picture.
 * The picture URL is whatever the server chose for this viewer, so a locked
 * photo never reaches here (it sends an aesthetic or nothing instead).
 */
export function RingAvatar({ uri, name, size = 36, ring = false, onPress }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const gap = ring ? Math.max(2, Math.round(size * 0.07)) : 0;
  const inner = size - gap * 4;

  const face = (
    <View style={[styles.center, { width: inner, height: inner, borderRadius: inner / 2 }]}>
      <LinearGradient colors={gradients.soft} style={StyleSheet.absoluteFill} />
      <AppText style={[styles.initials, { fontSize: Math.max(11, inner * 0.36) }]}>
        {initials(name)}
      </AppText>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, { width: inner, height: inner, borderRadius: inner / 2 }]}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );

  const body = ring ? (
    <LinearGradient
      colors={RING}
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={[styles.center, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <View
        style={[
          styles.center,
          {
            width: size - gap * 2,
            height: size - gap * 2,
            borderRadius: (size - gap * 2) / 2,
            backgroundColor: colors.bg,
          },
        ]}
      >
        {face}
      </View>
    </LinearGradient>
  ) : (
    <View style={{ width: size, height: size }}>{face}</View>
  );

  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityLabel={`Open ${name ?? 'profile'}`}>
      {body}
    </Pressable>
  );
}

/** Two or three tiny overlapping faces, for "Liked by …". */
export function AvatarStack({ people, size = 20 }) {
  const { colors } = useTheme();
  if (!people?.length) return null;
  return (
    <View style={styles.stack}>
      {people.slice(0, 3).map((p, i) => (
        <View
          key={p.publicShortId}
          style={[
            styles.stackItem,
            {
              marginLeft: i ? -size * 0.35 : 0,
              borderColor: colors.bg,
              borderRadius: (size + 4) / 2,
              zIndex: 3 - i,
            },
          ]}
        >
          <RingAvatar uri={p.avatar} name={p.displayName} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { color: palette.brownMuted, fontWeight: '700' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: { borderWidth: 2 },
});
