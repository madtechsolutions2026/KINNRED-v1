import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Button } from './Button';
import { SettingRow } from './SettingRow';
import { REPORT_REASONS, reportContent } from '@/lib/safety-api';
import { blockUser } from '@/lib/pings-api';
import { ApiError } from '@/lib/api';
import { radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';

const MAX_DETAILS = 1000;

/**
 * Report a person, circle, post or message (Apple guideline 1.2).
 *
 * Props:
 *  - target: { type: 'USER'|'CIRCLE'|'CIRCLE_POST'|'CIRCLE_MESSAGE'|'MESSAGE', id, label }
 *      `label` is shown in the title, e.g. "Priya" or "this message".
 *  - blockShortId: if set, offers "Also block" for that person (on by default).
 *  - onDone({ blocked }): called after a successful report.
 */
export function ReportSheet({ visible, target, blockShortId, onClose, onDone }) {
  const { colors } = useTheme();
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason(null);
      setDetails('');
      setAlsoBlock(true);
      setError(null);
      setSent(false);
    }
  }, [visible]);

  async function submit() {
    if (!reason || sending || !target) return;
    setSending(true);
    setError(null);
    let blocked = false;
    try {
      await reportContent({ targetType: target.type, targetId: target.id, reason, details });
      if (blockShortId && alsoBlock) {
        try {
          await blockUser(blockShortId);
          blocked = true;
        } catch {
          // The report went through; a failed block is not worth losing it over.
        }
      }
      setSent(true);
      onDone?.({ blocked });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setError('This is no longer available.');
      else if (e instanceof ApiError && e.status === 429) setError('Too many reports. Try again in a minute.');
      else setError(e instanceof ApiError ? e.message : 'Couldn’t send the report. Check your connection.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} />
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: colors.bgElevated }]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: spacing[3], paddingBottom: spacing[4] }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.handle}>
                <View style={[styles.grip, { backgroundColor: colors.border }]} />
              </View>

              {sent ? (
                <View style={styles.done}>
                  <Ionicons name="shield-checkmark-outline" size={40} color={colors.success} />
                  <AppText variant="headline" align="center">
                    Thanks for telling us
                  </AppText>
                  <AppText variant="footnote" color="textMuted" align="center">
                    Our team reviews every report, usually within 24 hours. The person isn’t told who
                    reported them.
                  </AppText>
                  <View style={{ height: spacing[3] }} />
                  <Button label="Done" onPress={onClose} />
                </View>
              ) : (
                <>
                  <AppText variant="headline">Report {target?.label ?? ''}</AppText>
                  <AppText variant="footnote" color="textMuted">
                    What’s wrong? Your report is private.
                  </AppText>

                  <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                    {REPORT_REASONS.map((r, i) => {
                      const selected = reason === r.value;
                      return (
                        <Pressable
                          key={r.value}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => setReason(r.value)}
                          style={[
                            styles.reason,
                            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                          ]}
                        >
                          <AppText variant="body" style={{ flex: 1 }}>
                            {r.label}
                          </AppText>
                          <Ionicons
                            name={selected ? 'radio-button-on' : 'radio-button-off'}
                            size={20}
                            color={selected ? colors.brand : colors.textFaint}
                          />
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    accessibilityLabel="More details"
                    value={details}
                    onChangeText={(t) => setDetails(t.slice(0, MAX_DETAILS))}
                    placeholder="Anything else we should know? (optional)"
                    placeholderTextColor={colors.textFaint}
                    multiline
                    style={[
                      styles.input,
                      noWebOutline,
                      {
                        color: colors.text,
                        backgroundColor: colors.fieldBg,
                        borderColor: colors.fieldBorder,
                        fontSize: typeScale.body.fontSize,
                      },
                    ]}
                  />

                  {blockShortId ? (
                    <SettingRow
                      label="Also block them"
                      description="You won’t see each other anywhere on Kinnred."
                      value={alsoBlock}
                      onValueChange={setAlsoBlock}
                    />
                  ) : null}

                  {error ? (
                    <AppText variant="footnote" color="danger">
                      {error}
                    </AppText>
                  ) : null}

                  <Button label="Send report" onPress={submit} loading={sending} disabled={!reason} />
                  <Button label="Cancel" variant="ghost" onPress={onClose} />
                </>
              )}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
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
    maxHeight: '92%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing[6],
  },
  handle: { alignItems: 'center', paddingVertical: spacing[4] },
  grip: { width: 40, height: 4, borderRadius: 2 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  reason: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing[5], paddingVertical: spacing[4] },
  input: {
    minHeight: 80,
    maxHeight: 140,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: spacing[4],
    textAlignVertical: 'top',
  },
  done: { alignItems: 'center', gap: spacing[3], paddingVertical: spacing[6] },
});
