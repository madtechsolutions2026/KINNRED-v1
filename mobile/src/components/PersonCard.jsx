import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Img as Image } from '@/components/Img';
import LinearGradient from 'react-native-linear-gradient';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { AppText } from './AppText';
import { fontFamily, gradients, palette } from '@/theme/tokens';
/**
 * Shown when a card has no picture to show: photos locked or missing and no
 * aesthetics. Warm brand gradient with soft rings, never a grey blur.
 */
function KinnredPlaceholder({ initials }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={gradients.vivid}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.ring, styles.ringLarge]} />
      <View style={[styles.ring, styles.ringSmall]} />
      <View style={styles.placeholder}>
        <View style={styles.monogram}>
          <AppText style={styles.initials}>{initials || 'K'}</AppText>
        </View>
      </View>
    </View>
  );
}

export const PersonCard = memo(function PersonCard({ person, onPress, width, isSelf = false }) {
  const [failed, setFailed] = useState(false);
  // What the card shows (D-085, client spec):
  //   photos unlocked            → first photo
  //   photos locked / no photo   → first aesthetic
  //   neither                    → Kinnred placeholder
  // A locked photo's blurred copy is never shown: aesthetics replace the blur.
  const locked = !!person.photosBlurred;
  const pictureUrl = !locked && person.photo ? person.photo.url : (person.aesthetic?.url ?? null);
  const isAesthetic = !!pictureUrl && pictureUrl !== person.photo?.url;
  useEffect(() => setFailed(false), [pictureUrl]);
  const image = !!pictureUrl && !failed;
  const initials = (person.displayName ?? 'K')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${isSelf ? 'Your profile: ' : ''}${person.displayName ?? 'Nearby'}, ${person.age}${locked ? ', photos locked' : ''}${isAesthetic ? ', showing an aesthetic' : ''}${!image ? ', no picture' : ''}`}
      style={({ pressed }) => [
        styles.card,
        {
          width: width ?? '31%',
          transform: [{ scale: pressed ? 0.97 : 1 }],
          borderWidth: isSelf ? 2 : 0,
          borderColor: palette.rose,
        },
      ]}
    >
      {image ? (
        <Image
          source={{ uri: pictureUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={180}
          onError={() => setFailed(true)}
        />
      ) : (
        <KinnredPlaceholder initials={initials} />
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0.12)', 'transparent', 'rgba(0,0,0,0.78)']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.top}>
        {/* A badge only for verified people; nothing for everyone else. */}
        {person.isVerified ? (
          <Ionicons
            name="shield-checkmark"
            size={14}
            color="#FFFFFF"
            accessibilityLabel="Verified"
          />
        ) : (
          <View />
        )}
        {isSelf ? (
          <View style={styles.you}>
            <AppText style={styles.youText}>You</AppText>
          </View>
        ) : person.online ? (
          <View style={styles.online} />
        ) : null}
      </View>
      {locked && (
        <View style={styles.lockBadge}>
          <Ionicons name="lock-closed" size={9} color="#FFFFFF" />
        </View>
      )}
      {isSelf && !image && (
        <View style={styles.noPhoto}>
          <AppText style={styles.lockText}>ADD PHOTOS</AppText>
        </View>
      )}
      <View style={styles.caption}>
        <AppText numberOfLines={1} style={styles.name}>
          {person.displayName ?? (isSelf ? 'Your profile' : 'Nearby')}{' '}
          <AppText style={styles.age}>{person.age}</AppText>
        </AppText>
        <AppText numberOfLines={1} style={styles.subtitle}>
          {isSelf
            ? 'Edit your profile'
            : person.lookingFor[0]
              ? {
                  FRIENDSHIP: 'Friends',
                  ACTIVITY_PARTNERS: 'Activities',
                  JUST_EXPLORING: 'Exploring',
                  DATING: 'Dating',
                  NETWORKING: 'Networking',
                }[person.lookingFor[0]]
              : 'Nearby'}
        </AppText>
        {person.planTitle ? (
          <AppText numberOfLines={1} style={styles.plan}>
            📅 {person.planTitle}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
});
const styles = StyleSheet.create({
  card: {
    aspectRatio: 0.72,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 7,
    alignItems: 'center',
  },
  online: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.amber,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  you: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  youText: { fontSize: 8, lineHeight: 11, color: palette.roseDeep },
  placeholder: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 12,
  },
  monogram: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontFamily: fontFamily.bodySemibold,
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 30,
  },
  // Small lock in the corner: photos exist but are locked. The picture shown
  // is an aesthetic or the placeholder, so no "PHOTOS" label over the art.
  lockBadge: {
    position: 'absolute',
    top: 28,
    left: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  ring: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  ringLarge: { width: '150%', aspectRatio: 1, top: '-10%' },
  ringSmall: { width: '95%', aspectRatio: 1, top: '16%' },
  lockText: {
    color: '#FFFFFF',
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 0.8,
  },
  noPhoto: { position: 'absolute', top: '67%', alignSelf: 'center' },
  caption: { paddingHorizontal: 7, paddingBottom: 8, gap: 1 },
  name: {
    fontFamily: 'LiberationSans-Bold',
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 16.3,
    letterSpacing: 0,
  },
  age: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    lineHeight: 16.3,
    fontFamily: 'LiberationSans',
  },
  plan: {
    fontFamily: 'LiberationSans',
    fontSize: 10,
    lineHeight: 13,
    marginTop: 2,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  subtitle: {
    fontFamily: 'LiberationSans',
    fontSize: 10,
    lineHeight: 12,
    color: 'rgba(255,255,255,0.85)',
  },
});
