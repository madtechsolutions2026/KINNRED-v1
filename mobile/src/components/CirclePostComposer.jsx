import { useState } from 'react';
import { Alert, ScrollView, Pressable, StyleSheet, TextInput, View } from 'react-native';
import ImageCropPicker from 'react-native-image-crop-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { AppText } from './AppText';
import { Button } from './Button';
import { createPost } from '@/lib/circles-api';
import { uploadProfilePhoto, waitForProcessing } from '@/lib/media-api';
import { Img as Image } from './Img';
import { ApiError } from '@/lib/api';
import { radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';
import { AnimatedSheet } from './AnimatedSheet';

const MAX = 2200;
const MAX_PHOTOS = 10;
const PRESETS = [
  { label: 'In 1 hour', hours: 1 },
  { label: 'Tomorrow', hours: 24 },
  { label: 'In a week', hours: 24 * 7 },
];

export function CirclePostComposer({ visible, circleShortId, onClose, onPosted }) {
  const { colors } = useTheme();
  const [body, setBody] = useState('');
  const [scheduleHours, setScheduleHours] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [progress, setProgress] = useState(null);

  async function pickPhotos() {
    try {
      const picked = await ImageCropPicker.openPicker({
        mediaType: 'photo',
        multiple: true,
        maxFiles: MAX_PHOTOS - photos.length,
        compressImageMaxWidth: 1440,
        compressImageMaxHeight: 1800,
        compressImageQuality: 0.85,
        forceJpg: true,
      });
      const list = Array.isArray(picked) ? picked : [picked];
      setPhotos((cur) => [...cur, ...list].slice(0, MAX_PHOTOS));
    } catch (e) {
      if (e?.code === 'E_PICKER_CANCELLED') return;
      Alert.alert('Couldn’t open your photos', 'Allow photo access in Settings and try again.');
    }
  }

  /** Uploads every photo straight to storage, then waits until each is checked. */
  async function uploadPhotos() {
    const ids = [];
    for (let i = 0; i < photos.length; i += 1) {
      setProgress(`Uploading ${i + 1} of ${photos.length}…`);
      const p = photos[i];
      const { assetId } = await uploadProfilePhoto(
        { uri: p.path, mimeType: p.mime || 'image/jpeg', fileSize: p.size },
        'CIRCLE_POST',
      );
      ids.push(assetId);
    }
    setProgress('Finishing…');
    const done = await Promise.all(ids.map((id) => waitForProcessing(id, { kind: 'CIRCLE_POST' })));
    const bad = done.find((a) => a.status !== 'READY');
    if (bad) {
      throw new ApiError(400, {
        statusCode: 400,
        message:
          bad.rejectionReason || 'One of the photos couldn’t be used. Remove it and try again.',
      });
    }
    return ids;
  }

  async function submit() {
    const text = body.trim();
    if ((!text && photos.length === 0) || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const imageIds = photos.length ? await uploadPhotos() : undefined;
      setProgress(null);
      const scheduledFor =
        scheduleHours != null
          ? new Date(Date.now() + scheduleHours * 3600_000).toISOString()
          : undefined;
      const post = await createPost(circleShortId, {
        body: text,
        imageIds,
        scheduledFor,
      });
      setBody('');
      setPhotos([]);
      setScheduleHours(null);
      onPosted(post);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t post.');
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  }

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8 }}
          showsVerticalScrollIndicator={false}
        >
          <AppText variant="headline">New post</AppText>
          <AppText variant="footnote" color="textMuted" style={styles.sub}>
            This goes to every member of the circle.
          </AppText>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photos}
          >
            {photos.map((p, i) => (
              <View key={p.path + i} style={styles.thumbWrap}>
                <Image
                  source={{ uri: p.path }}
                  style={[styles.thumb, { backgroundColor: colors.surface }]}
                  contentFit="contain"
                />
                <Pressable
                  onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))}
                  hitSlop={8}
                  style={styles.remove}
                  accessibilityLabel="Remove photo"
                >
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                </Pressable>
                {i === 0 ? (
                  <View style={styles.coverTag}>
                    <AppText variant="caption" style={styles.coverText}>
                      Cover
                    </AppText>
                  </View>
                ) : null}
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable
                onPress={pickPhotos}
                style={[
                  styles.addTile,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <Ionicons name="images-outline" size={26} color={colors.brand} />
                <AppText variant="caption" color="textMuted">
                  {photos.length ? 'Add more' : 'Add photos'}
                </AppText>
              </Pressable>
            ) : null}
          </ScrollView>

          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={
              photos.length ? 'Write a caption…' : 'Share an update, a plan, a reminder…'
            }
            placeholderTextColor={colors.textFaint}
            multiline
            maxLength={MAX + 40}
            style={[
              typeScale.body,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              noWebOutline,
            ]}
          />
          <AppText variant="caption" color="textFaint" align="right">
            {body.trim().length}/{MAX}
          </AppText>

          <AppText variant="overline" color="textFaint" style={styles.scheduleLabel}>
            Schedule
          </AppText>
          <View style={styles.presets}>
            <Preset
              label="Post now"
              on={scheduleHours == null}
              onPress={() => setScheduleHours(null)}
            />
            {PRESETS.map((p) => (
              <Preset
                key={p.label}
                label={p.label}
                on={scheduleHours === p.hours}
                onPress={() => setScheduleHours(p.hours)}
              />
            ))}
          </View>

          {error ? (
            <AppText variant="footnote" color="danger" style={styles.err}>
              {error}
            </AppText>
          ) : null}

          {progress ? (
            <AppText variant="footnote" color="textMuted" align="center">
              {progress}
            </AppText>
          ) : null}

          <Button
            label={scheduleHours == null ? 'Share' : 'Schedule post'}
            onPress={submit}
            loading={submitting}
            disabled={!body.trim() && photos.length === 0}
          />
        </ScrollView>
      </SafeAreaView>
    </AnimatedSheet>
  );
}

function Preset({ label, on, onPress }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.preset,
        {
          backgroundColor: on ? colors.brand : colors.surface,
          borderColor: on ? colors.brand : colors.border,
        },
      ]}
    >
      <AppText variant="caption" style={{ color: on ? colors.textOnBrand : colors.textMuted }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  backdropFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    maxHeight: '100%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[6],
    gap: spacing[3],
  },
  handle: { alignItems: 'center', paddingVertical: spacing[4] },
  grip: { width: 40, height: 4, borderRadius: 2 },
  sub: { marginBottom: spacing[2] },
  input: {
    minHeight: 110,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: spacing[4],
    textAlignVertical: 'top',
  },
  scheduleLabel: { marginTop: spacing[3] },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  preset: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  err: { marginBottom: spacing[2] },
  photos: { gap: spacing[3], paddingVertical: spacing[2] },
  thumbWrap: { width: 96, height: 120 },
  thumb: { width: 96, height: 120, borderRadius: radius.md },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  coverText: { color: '#FFFFFF' },
  addTile: {
    width: 96,
    height: 120,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
  },
});
