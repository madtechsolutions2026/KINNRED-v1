import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Img as Image } from '@/components/Img';
import LinearGradient from 'react-native-linear-gradient';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { gradients, palette, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

function initials(name) {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ uri, name, size = 64, blurred = false, onPress, editable = false }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  // Round everywhere, to match the post and comment avatars (D-088).
  const radiusValue = size / 2;
  const showImage = uri && !failed;
  const badgeSize = Math.max(22, Math.round(size * 0.3));

  const circle = (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radiusValue,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {!showImage && (
        <LinearGradient colors={gradients.soft} style={StyleSheet.absoluteFill} />
      )}
      {showImage ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={200}
          blurRadius={blurred ? 18 : 0}
          onError={() => setFailed(true)}
        />
      ) : (
        <AppText style={[typeScale.headline, { color: palette.brownMuted, fontSize: size * 0.34 }]}>
          {initials(name)}
        </AppText>
      )}
    </View>
  );

  if (!onPress && !editable) return circle;

  const content = (
    <View style={{ width: size, height: size }}>
      {circle}
      {editable ? (
        <View
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: colors.brand,
              borderColor: colors.bg,
            },
          ]}
        >
          <Ionicons name="camera" size={badgeSize * 0.55} color={colors.textOnBrand} />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={editable ? 'Change profile photo' : 'View photos'}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  pressed: { opacity: 0.85 },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
});
