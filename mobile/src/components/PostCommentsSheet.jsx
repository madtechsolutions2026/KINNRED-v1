import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedSheet } from './AnimatedSheet';
import { AppText } from './AppText';
import { Avatar } from './Avatar';
import { ApiError } from '@/lib/api';
import { addComment, deleteComment, getComments } from '@/lib/circles-api';
import { radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/**
 * Comments on a circle post (D-087). Oldest first, like a conversation;
 * long-press your own comment (or any, as a circle admin) to delete it.
 * `onCountChange(n)` keeps the card's "View all N comments" in step.
 */
export function PostCommentsSheet({ visible, circleShortId, post, onClose, onCountChange }) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef(null);

  const load = useCallback(async () => {
    if (!post) return;
    setError(null);
    try {
      const res = await getComments(circleShortId, post.id);
      setItems(res.comments);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t load comments.');
    }
  }, [circleShortId, post]);

  useEffect(() => {
    if (visible) {
      setItems(null);
      setText('');
      void load();
    }
  }, [visible, load]);

  async function send() {
    const body = text.trim();
    if (!body || sending || !post) return;
    setSending(true);
    setError(null);
    try {
      const c = await addComment(circleShortId, post.id, body);
      setText('');
      setItems((cur) => {
        const next = [...(cur ?? []), c];
        onCountChange?.(post.id, next.length);
        return next;
      });
      requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t send your comment.');
    } finally {
      setSending(false);
    }
  }

  function confirmDelete(c) {
    if (!c.canDelete) return;
    Alert.alert('Delete comment?', c.body.slice(0, 120), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteComment(circleShortId, post.id, c.id);
            setItems((cur) => {
              const next = (cur ?? []).filter((x) => x.id !== c.id);
              onCountChange?.(post.id, next.length);
              return next;
            });
          } catch (e) {
            Alert.alert('Couldn’t delete', e instanceof ApiError ? e.message : 'Try again.');
          }
        },
      },
    ]);
  }

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <SafeAreaView edges={['bottom']} style={[styles.sheet, { height: height * 0.72 }]}>
        <AppText variant="headline" align="center" style={styles.title}>
          Comments
        </AppText>
        <View style={[styles.rule, { backgroundColor: colors.border }]} />

        {items === null && !error ? (
          <ActivityIndicator color={colors.brand} style={styles.loader} />
        ) : (
          <FlatList
            ref={list}
            data={items ?? []}
            keyExtractor={(c) => c.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              error ? (
                <AppText variant="footnote" color="danger">
                  {error}
                </AppText>
              ) : null
            }
            ListEmptyComponent={
              error ? null : (
                <View style={styles.empty}>
                  <Ionicons name="chatbubbles-outline" size={40} color={colors.textFaint} />
                  <AppText variant="bodyStrong">No comments yet</AppText>
                  <AppText variant="footnote" color="textMuted">
                    Start the conversation.
                  </AppText>
                </View>
              )
            }
            renderItem={({ item }) => (
              <Pressable
                onLongPress={() => confirmDelete(item)}
                delayLongPress={350}
                style={styles.comment}
              >
                <Avatar name={item.author.displayName} size={32} />
                <View style={styles.commentBody}>
                  <AppText variant="body">
                    <AppText variant="bodyStrong">
                      {item.author.displayName ?? `@${item.author.publicShortId}`}{' '}
                    </AppText>
                    {item.body}
                  </AppText>
                  <AppText variant="caption" color="textFaint">
                    {timeAgo(item.createdAt)}
                    {item.canDelete ? ' · hold to delete' : ''}
                  </AppText>
                </View>
              </Pressable>
            )}
          />
        )}

        <View style={[styles.inputRow, { borderTopColor: colors.border }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Add a comment…"
            placeholderTextColor={colors.textFaint}
            maxLength={500}
            multiline
            style={[
              typeScale.body,
              styles.input,
              { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
              noWebOutline,
            ]}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim() || sending}
            hitSlop={8}
            accessibilityLabel="Post comment"
          >
            {sending ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <AppText variant="bodyStrong" color={text.trim() ? 'brand' : 'textFaint'}>
                Post
              </AppText>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </AnimatedSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: spacing[5] },
  title: { paddingBottom: spacing[3] },
  rule: { height: StyleSheet.hairlineWidth },
  loader: { marginTop: spacing[8] },
  list: { flex: 1 },
  listContent: { paddingVertical: spacing[4], gap: spacing[5], flexGrow: 1 },
  empty: { alignItems: 'center', gap: spacing[2], marginTop: spacing[9] },
  comment: { flexDirection: 'row', gap: spacing[3] },
  commentBody: { flex: 1, gap: 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
});
