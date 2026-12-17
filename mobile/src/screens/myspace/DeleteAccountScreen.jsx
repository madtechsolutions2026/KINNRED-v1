import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { deleteMyAccount } from '@/lib/safety-api';
import { ApiError } from '@/lib/api';
import { radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';

/**
 * In-app account deletion (App Store 5.1.1(v), Google Play account deletion
 * policy). Backend: DELETE /users/me (D-078). Typing DELETE is the
 * confirmation; there is no undo.
 */
export default function DeleteAccountScreen() {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  const confirmed = typed.trim().toUpperCase() === 'DELETE';

  async function onDelete() {
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteMyAccount();
      // The account is gone; signing out clears tokens and the socket and
      // sends the app back to the phone screen.
      await signOut();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'Couldn’t delete your account. Check your connection and try again.',
      );
      setDeleting(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.gutter}>
        <ScreenHeader title="Delete account" />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Ionicons name="warning-outline" size={36} color={colors.danger} />
        <AppText variant="title">This can’t be undone</AppText>
        <AppText variant="body" color="textMuted">
          Deleting your account permanently removes:
        </AppText>
        <View style={styles.list}>
          {[
            'Your profile, photos and verification documents',
            'All your pings and chat messages',
            'Circles you created — including their posts and chats, for every member',
            'Your memberships, plans, blocks and settings',
          ].map((line) => (
            <View key={line} style={styles.item}>
              <AppText color="textMuted">•</AppText>
              <AppText variant="body" color="textMuted" style={{ flex: 1 }}>
                {line}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="footnote" color="textFaint">
          If you just want a break, turn off “Show me in the Grid” in Myspace instead.
        </AppText>

        <AppText variant="bodyStrong" style={{ marginTop: spacing[5] }}>
          Type DELETE to confirm
        </AppText>
        <TextInput
          accessibilityLabel="Type DELETE to confirm"
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="DELETE"
          placeholderTextColor={colors.textFaint}
          style={[
            styles.input,
            noWebOutline,
            {
              color: colors.text,
              backgroundColor: colors.fieldBg,
              borderColor: confirmed ? colors.danger : colors.fieldBorder,
              fontSize: typeScale.body.fontSize,
            },
          ]}
        />
        {error ? (
          <AppText variant="footnote" color="danger">
            {error}
          </AppText>
        ) : null}
        <Button
          label="Permanently delete my account"
          onPress={onDelete}
          loading={deleting}
          disabled={!confirmed}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  gutter: { paddingHorizontal: spacing[6] },
  body: { paddingHorizontal: spacing[6], paddingBottom: spacing[9], gap: spacing[3] },
  list: { gap: spacing[2] },
  item: { flexDirection: 'row', gap: spacing[3] },
  input: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: spacing[4],
    letterSpacing: 2,
  },
});
