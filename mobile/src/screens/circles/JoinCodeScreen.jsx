import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/BackButton';
import { Button } from '@/components/Button';
import { KeyboardAware } from '@/components/KeyboardAware';
import { ApiError } from '@/lib/api';
import { useCircles } from '@/lib/circles';
import { joinByInvite, previewInvite } from '@/lib/circles-api';
import { useLocalSearchParams, useRouter } from '@/lib/router';
import { gradients, radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';

const TIER = {
  OPEN: { icon: 'globe-outline', label: 'Open circle' },
  INVITE_ONLY: { icon: 'mail-outline', label: 'Invite-only circle' },
  INCOGNITO: { icon: 'eye-off-outline', label: 'Incognito circle' },
};

/** Typed or pasted, with or without the dash or a whole link: keep the code. */
function cleanCode(text) {
  const fromLink = text.match(/\/c\/([A-Za-z0-9-]+)/);
  return (fromLink ? fromLink[1] : text)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}
const pretty = (c) => (c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

/**
 * Join a circle with an invite code or a pasted invite link (D-090). Shows
 * which circle it is first, then joins in one tap. Works for every tier —
 * the code is the admin's invitation, Incognito circles included.
 */
export default function JoinCodeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const circles = useCircles();
  const [code, setCode] = useState(cleanCode(params.code ?? ''));
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function find() {
    if (code.length !== 8 || busy) return;
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      setPreview(await previewInvite(code));
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? 'That code doesn’t work. Check it, or ask for a new link.'
          : e instanceof ApiError
          ? e.message
          : 'Couldn’t check the code. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    if (!preview || busy) return;
    if (preview.membershipStatus === 'ACTIVE') {
      router.replace(`/circles/${preview.publicShortId}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await joinByInvite(code);
      void circles?.reload?.();
      router.replace(`/circles/${res.publicShortId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t join. Try again.');
      setBusy(false);
    }
  }

  const tier = preview ? TIER[preview.tier] ?? TIER.OPEN : null;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.top}>
        <BackButton />
      </View>
      <KeyboardAware style={styles.flex}>
        <View style={styles.body}>
          <LinearGradient
            colors={gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <Ionicons name="key" size={36} color="#FFFFFF" />
          </LinearGradient>
          <AppText variant="display" align="center">
            Join with code
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            Enter the code from your invite, or paste the whole link.
          </AppText>

          <TextInput
            value={pretty(code)}
            onChangeText={(t) => {
              setCode(cleanCode(t));
              setPreview(null);
              setError(null);
            }}
            placeholder="ABCD-EFGH"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus={!params.code}
            maxLength={40}
            returnKeyType="search"
            onSubmitEditing={find}
            style={[
              typeScale.title,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.fieldBg,
                borderColor: colors.fieldBorder,
              },
              noWebOutline,
            ]}
          />

          {preview ? (
            <View
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.cardHead}>
                <View style={[styles.tierDot, { backgroundColor: colors.brandSoft }]}>
                  <Ionicons name={tier.icon} size={18} color={colors.brand} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="headline" numberOfLines={2}>
                    {preview.name}
                  </AppText>
                  <AppText variant="footnote" color="textMuted">
                    {tier.label} · {preview.memberCount}{' '}
                    {preview.memberCount === 1 ? 'member' : 'members'}
                  </AppText>
                </View>
              </View>
              {preview.description ? (
                <AppText variant="body" color="textMuted" numberOfLines={4}>
                  {preview.description}
                </AppText>
              ) : null}
            </View>
          ) : null}

          {error ? (
            <AppText variant="footnote" color="danger" align="center">
              {error}
            </AppText>
          ) : null}
        </View>

        <View style={styles.bottom}>
          {preview ? (
            <Button
              label={preview.membershipStatus === 'ACTIVE' ? 'Open circle' : 'Join circle'}
              onPress={join}
              loading={busy}
            />
          ) : (
            <Button
              label="Find circle"
              onPress={find}
              loading={busy}
              disabled={code.length !== 8}
            />
          )}
          {busy && !preview ? <ActivityIndicator color={colors.brand} /> : null}
        </View>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { paddingHorizontal: spacing[5], paddingTop: spacing[2] },
  body: { flex: 1, justifyContent: 'center', gap: spacing[5], paddingHorizontal: spacing[7] },
  hero: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.lg,
    paddingVertical: spacing[4],
    textAlign: 'center',
    letterSpacing: 3,
  },
  card: {
    gap: spacing[3],
    padding: spacing[5],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  tierDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { paddingHorizontal: spacing[7], paddingBottom: spacing[5], gap: spacing[3] },
});
