import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import ImageCropPicker from 'react-native-image-crop-picker';
import { Img as Image } from '@/components/Img';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ApiError } from '@/lib/api';
import { useProfile } from '@/lib/profile';
import { deletePhoto, listOwnMedia, uploadProfilePhoto, waitForProcessing } from '@/lib/media-api';
import { getVerificationStatus, submitVerification } from '@/lib/verification-api';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

const KYC = 'KYC_DOCUMENT';

const TIPS = [
  'Face the camera, with your whole face in the frame',
  'Good light, no sunglasses, hat or mask',
  'Just you in the photo',
];

/**
 * Selfie verification. The selfie goes to the separate KYC store (never your
 * profile), and a reviewer compares it with your profile photos. Approval
 * gives the verified badge and lets you create Circles; it never unlocks
 * anyone's photos.
 */
export default function VerificationScreen() {
  const { colors } = useTheme();
  const { profile, reload: reloadProfile } = useProfile();
  const [status, setStatus] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [busy, setBusy] = useState(null); // null | 'uploading' | 'checking' | 'submitting'
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const s = await getVerificationStatus();
      setStatus(s);
      if (s.isVerified && !profile?.isVerified) void reloadProfile();
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Couldn’t load your verification status.');
    }
  }, [profile?.isVerified, reloadProfile]);

  useEffect(() => {
    void load();
  }, [load]);

  async function takeSelfie() {
    setError(null);
    try {
      const image = await ImageCropPicker.openCamera({
        mediaType: 'photo',
        useFrontCamera: true,
        cropping: false,
        compressImageMaxWidth: 1280,
        compressImageMaxHeight: 1600,
        compressImageQuality: 0.85,
      });
      setSelfie(image);
    } catch (e) {
      if (e?.code === 'E_PICKER_CANCELLED') return;
      if (e?.code === 'E_NO_CAMERA_PERMISSION') {
        setError('Camera access is needed for the selfie. Allow it in Settings, then try again.');
        return;
      }
      setError('Couldn’t open the camera. Try again.');
    }
  }

  async function submit() {
    if (!selfie || busy) return;
    setError(null);
    try {
      // Old selfies from earlier attempts are no longer needed: remove them so
      // only the one under review is kept in the KYC store.
      setBusy('uploading');
      const old = await listOwnMedia(KYC).catch(() => []);
      await Promise.allSettled(old.map((a) => deletePhoto(a.id)));

      const { assetId } = await uploadProfilePhoto(
        { uri: selfie.path, mimeType: selfie.mime || 'image/jpeg', fileSize: selfie.size },
        KYC,
      );
      setBusy('checking');
      const asset = await waitForProcessing(assetId, { kind: KYC });
      if (asset.status !== 'READY') {
        throw new ApiError(400, {
          statusCode: 400,
          message: asset.rejectionReason || 'That photo couldn’t be used. Take another one.',
        });
      }
      setBusy('submitting');
      await submitVerification(assetId);
      setSelfie(null);
      await load();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : 'Something went wrong. Check your connection and try again.',
      );
    } finally {
      setBusy(null);
    }
  }

  const latest = status?.latestRequest;
  const state = status?.isVerified ? 'VERIFIED' : latest?.state === 'PENDING' ? 'PENDING' : 'START';
  const rejected = state === 'START' && latest?.state === 'REJECTED';
  const noPhotos = !(profile?.photos?.length > 0);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.gutter}>
        <ScreenHeader title="Get verified" />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {!status && !loadError ? (
          <ActivityIndicator color={colors.brand} style={styles.loader} />
        ) : loadError ? (
          <>
            <AppText variant="body" color="danger">
              {loadError}
            </AppText>
            <Button label="Try again" variant="secondary" onPress={load} />
          </>
        ) : state === 'VERIFIED' ? (
          <View style={styles.center}>
            <Ionicons name="checkmark-circle" size={64} color={colors.success} />
            <AppText variant="title">You’re verified</AppText>
            <AppText variant="body" color="textMuted" style={styles.centerText}>
              Your profile shows the verified badge, and you can create Circles.
            </AppText>
          </View>
        ) : state === 'PENDING' ? (
          <View style={styles.center}>
            <Ionicons name="time-outline" size={60} color={colors.warning} />
            <AppText variant="title">Under review</AppText>
            <AppText variant="body" color="textMuted" style={styles.centerText}>
              We’re checking your selfie against your profile photos. You’ll get a notification when
              it’s done.
            </AppText>
            <Button label="Refresh" variant="secondary" onPress={load} />
          </View>
        ) : (
          <>
            <Ionicons name="shield-checkmark-outline" size={40} color={colors.brand} />
            <AppText variant="title">Show it’s really you</AppText>
            <AppText variant="body" color="textMuted">
              Take a quick selfie. We compare it with your profile photos and add a verified badge
              to your profile. Your selfie is never shown on your profile.
            </AppText>

            {rejected ? (
              <View style={[styles.notice, { borderColor: colors.danger }]}>
                <AppText variant="bodyStrong" color="danger">
                  Your last selfie wasn’t approved
                </AppText>
                {latest.reason ? (
                  <AppText variant="footnote" color="textMuted">
                    {latest.reason}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            {noPhotos ? (
              <View style={[styles.notice, { borderColor: colors.border }]}>
                <AppText variant="footnote" color="textMuted">
                  Add a clear face photo to your profile first, so there’s something to compare your
                  selfie with.
                </AppText>
              </View>
            ) : null}

            {selfie ? (
              <Image
                source={{ uri: selfie.path }}
                style={[styles.preview, { backgroundColor: colors.surface }]}
                contentFit="cover"
              />
            ) : (
              <View style={styles.tips}>
                {TIPS.map((t) => (
                  <View key={t} style={styles.tip}>
                    <Ionicons name="checkmark" size={18} color={colors.success} />
                    <AppText variant="body" style={styles.tipText}>
                      {t}
                    </AppText>
                  </View>
                ))}
              </View>
            )}

            {error ? (
              <AppText variant="footnote" color="danger">
                {error}
              </AppText>
            ) : null}
            {error?.startsWith('Camera access') ? (
              <Button
                label="Open settings"
                variant="secondary"
                onPress={() => Linking.openSettings()}
              />
            ) : null}

            {selfie ? (
              <View style={styles.actions}>
                <Button
                  label={
                    busy === 'uploading'
                      ? 'Uploading…'
                      : busy === 'checking'
                      ? 'Checking photo…'
                      : busy === 'submitting'
                      ? 'Sending…'
                      : 'Send for review'
                  }
                  loading={!!busy}
                  disabled={!!busy}
                  onPress={submit}
                />
                <Button label="Retake" variant="secondary" disabled={!!busy} onPress={takeSelfie} />
              </View>
            ) : (
              <Button label={rejected ? 'Take a new selfie' : 'Take selfie'} onPress={takeSelfie} />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  gutter: { paddingHorizontal: spacing[6] },
  body: { padding: spacing[6], gap: spacing[5], paddingBottom: spacing[10] },
  loader: { marginTop: spacing[10] },
  center: { alignItems: 'center', gap: spacing[4], marginTop: spacing[8] },
  centerText: { textAlign: 'center' },
  notice: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.md,
    padding: spacing[4],
    gap: spacing[2],
  },
  tips: { gap: spacing[3] },
  tip: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  tipText: { flex: 1 },
  preview: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.lg },
  actions: { gap: spacing[3] },
});
