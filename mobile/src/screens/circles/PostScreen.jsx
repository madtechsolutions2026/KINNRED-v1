import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { AppText } from "@/components/AppText";
import { BackButton } from "@/components/BackButton";
import { KeyboardAware } from "@/components/KeyboardAware";
import { RingAvatar } from "@/components/RingAvatar";
import { timeAgo } from "@/components/CirclePostCard";
import { ApiError } from "@/lib/api";
import {
  addComment,
  deleteComment,
  deletePost,
  getComments,
  getPost,
} from "@/lib/circles-api";
import { useProfile } from "@/lib/profile";
import { useLocalSearchParams, useRouter } from "@/lib/router";
import { radius, spacing, typeScale } from "@/theme/tokens";
import { useTheme } from "@/theme/theme";
import { noWebOutline } from "@/theme/web";

const EMOJI = ["❤️", "🙌", "🔥", "👏", "😍", "😂", "😮", "😢"];
const nameOf = (p) => p?.displayName ?? `@${p?.publicShortId}`;

/**
 * A post's comments, full screen (D-087). The caption sits on top like the
 * first comment; the message box is pinned above the keyboard with a row of
 * quick emoji. Tap a picture or name to open that person's profile; hold your
 * own comment (any comment, as a circle admin) to delete it. Tap Reply under a
 * comment to answer it; replies sit indented under the comment they answer
 * (one level deep, D-094).
 */

/** Top-level comments in order, each followed by its replies. */
function threaded(items) {
  if (!items) return items;
  const ids = new Set(items.map((c) => c.id));
  const replies = new Map();
  const tops = [];
  for (const c of items) {
    if (c.parentId && ids.has(c.parentId)) {
      if (!replies.has(c.parentId)) replies.set(c.parentId, []);
      replies.get(c.parentId).push(c);
    } else {
      tops.push(c);
    }
  }
  const out = [];
  for (const t of tops) {
    out.push({ ...t, isReply: false });
    for (const r of replies.get(t.id) ?? []) out.push({ ...r, isReply: true });
  }
  return out;
}
export default function PostScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { shortId, postId, focus, emoji } = useLocalSearchParams();
  const { profile } = useProfile();
  const [post, setPost] = useState(null);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState(emoji ?? "");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const list = useRef(null);
  const input = useRef(null);
  const rows = useMemo(() => threaded(items), [items]);

  const myAvatar =
    profile?.photos?.[0]?.url ?? profile?.aesthetics?.[0]?.url ?? null;

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, c] = await Promise.all([
        getPost(shortId, postId),
        getComments(shortId, postId),
      ]);
      setPost(p);
      setItems(c.comments);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t load comments.");
      setItems((cur) => cur ?? []);
    }
  }, [shortId, postId]);

  // The screen is reused when another post is opened: start clean each time.
  useEffect(() => {
    setPost(null);
    setItems(null);
    setText(emoji ?? "");
    setReplyTo(null);
    void load();
  }, [load, emoji]);

  const openProfile = (personId) =>
    router.push(`/circles/${shortId}/people/${encodeURIComponent(personId)}`);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const parentId = replyTo ? replyTo.parentId ?? replyTo.id : undefined;
      const c = await addComment(shortId, postId, body, parentId);
      setText("");
      setItems((cur) => [...(cur ?? []), c]);
      if (!replyTo)
        requestAnimationFrame(() =>
          list.current?.scrollToEnd({ animated: true })
        );
      setReplyTo(null);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Couldn’t send your comment."
      );
    } finally {
      setSending(false);
    }
  }

  function confirmDelete(c) {
    if (!c.canDelete) return;
    Alert.alert("Delete comment?", c.body.slice(0, 120), [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteComment(shortId, postId, c.id);
            // Deleting a comment removes its replies too.
            setItems((cur) =>
              (cur ?? []).filter((x) => x.id !== c.id && x.parentId !== c.id)
            );
            if (replyTo?.id === c.id) setReplyTo(null);
          } catch (e) {
            Alert.alert(
              "Couldn’t delete",
              e instanceof ApiError ? e.message : "Try again."
            );
          }
        },
      },
    ]);
  }

  function startReply(c) {
    setReplyTo(c);
    const tag = `@${c.author.displayName ?? c.author.publicShortId} `;
    setText((t) => (t.startsWith(tag) ? t : tag + t));
    requestAnimationFrame(() => input.current?.focus());
  }

  function cancelReply() {
    if (replyTo) {
      const tag = `@${
        replyTo.author.displayName ?? replyTo.author.publicShortId
      } `;
      setText((t) => (t.startsWith(tag) ? t.slice(tag.length) : t));
    }
    setReplyTo(null);
  }

  const caption =
    post && post.body ? (
      <View style={[styles.caption, { borderBottomColor: colors.border }]}>
        <RingAvatar
          uri={post.author.avatar}
          name={post.author.displayName}
          size={36}
          ring
          onPress={() => openProfile(post.author.publicShortId)}
        />
        <View style={styles.commentBody}>
          <AppText variant="body">
            <AppText
              variant="bodyStrong"
              onPress={() => openProfile(post.author.publicShortId)}
            >
              {nameOf(post.author)}{" "}
            </AppText>
            {post.body}
          </AppText>
          <AppText variant="caption" color="textFaint">
            {timeAgo(post.createdAt)}
          </AppText>
        </View>
      </View>
    ) : null;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <BackButton />
        <AppText variant="headline" style={styles.headerTitle}>
          Comments
        </AppText>
        {post?.mine ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete post"
            hitSlop={10}
            style={styles.headerSide}
            onPress={() =>
              Alert.alert(
                "Delete this post?",
                "Its photos, likes and comments are removed too.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                      try {
                        await deletePost(shortId, postId);
                        router.back();
                      } catch (e) {
                        Alert.alert(
                          "Couldn’t delete",
                          e instanceof ApiError ? e.message : "Try again."
                        );
                      }
                    },
                  },
                ]
              )
            }
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        ) : (
          <View style={styles.headerSide} />
        )}
      </View>

      <KeyboardAware style={styles.flex}>
        {items === null ? (
          <ActivityIndicator color={colors.brand} style={styles.loader} />
        ) : (
          <FlatList
            ref={list}
            data={rows}
            keyExtractor={(c) => c.id}
            style={styles.flex}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            ListHeaderComponent={
              <>
                {caption}
                {error ? (
                  <AppText
                    variant="footnote"
                    color="danger"
                    style={styles.error}
                  >
                    {error}
                  </AppText>
                ) : null}
              </>
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <AppText style={styles.emptyEmoji}>💬</AppText>
                <AppText variant="headline">No comments yet</AppText>
                <AppText variant="footnote" color="textMuted">
                  Be the first to say something nice.
                </AppText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onLongPress={() => confirmDelete(item)}
                delayLongPress={350}
                style={[styles.comment, item.isReply && styles.reply]}
              >
                <RingAvatar
                  uri={item.author.avatar}
                  name={item.author.displayName}
                  size={item.isReply ? 26 : 34}
                  onPress={() => openProfile(item.author.publicShortId)}
                />
                <View style={styles.commentBody}>
                  <View style={styles.nameRow}>
                    <AppText
                      variant="subhead"
                      style={styles.bold}
                      onPress={() => openProfile(item.author.publicShortId)}
                    >
                      {nameOf(item.author)}
                    </AppText>
                    <AppText variant="caption" color="textFaint">
                      {timeAgo(item.createdAt)}
                    </AppText>
                  </View>
                  <AppText variant="body">{item.body}</AppText>
                  <Pressable
                    onPress={() => startReply(item)}
                    hitSlop={8}
                    style={styles.replyBtn}
                  >
                    <AppText
                      variant="caption"
                      color="textMuted"
                      style={styles.bold}
                    >
                      Reply
                    </AppText>
                  </Pressable>
                </View>
                {item.canDelete ? (
                  <Pressable onPress={() => confirmDelete(item)} hitSlop={10}>
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={colors.textFaint}
                    />
                  </Pressable>
                ) : null}
              </Pressable>
            )}
          />
        )}

        <View
          style={[
            styles.composer,
            { borderTopColor: colors.border, backgroundColor: colors.bg },
          ]}
        >
          {replyTo ? (
            <View
              style={[styles.replyBar, { backgroundColor: colors.brandSoft }]}
            >
              <AppText
                variant="footnote"
                color="textMuted"
                style={styles.flex}
                numberOfLines={1}
              >
                Replying to{" "}
                <AppText variant="footnote" style={styles.bold}>
                  {nameOf(replyTo.author)}
                </AppText>
              </AppText>
              <Pressable
                onPress={cancelReply}
                hitSlop={10}
                accessibilityLabel="Cancel reply"
              >
                <Ionicons name="close" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ) : null}
          <View style={styles.emojiRow}>
            {EMOJI.map((e) => (
              <Pressable
                key={e}
                onPress={() => setText((t) => t + e)}
                hitSlop={6}
              >
                <AppText style={styles.emoji}>{e}</AppText>
              </Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <RingAvatar uri={myAvatar} name={profile?.displayName} size={34} />
            <View style={[styles.inputPill, { borderColor: colors.border }]}>
              <TextInput
                ref={input}
                value={text}
                onChangeText={setText}
                autoFocus={focus === true || focus === "true"}
                placeholder={
                  replyTo
                    ? `Reply to ${nameOf(replyTo.author)}…`
                    : post
                    ? `Add a comment for ${nameOf(post.author)}…`
                    : "Add a comment…"
                }
                placeholderTextColor={colors.textFaint}
                maxLength={500}
                multiline
                style={[
                  typeScale.body,
                  styles.input,
                  { color: colors.text },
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
                  <AppText
                    variant="bodyStrong"
                    color={text.trim() ? "brand" : "textFaint"}
                  >
                    Post
                  </AppText>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { flex: 1, textAlign: "center" },
  headerSide: { width: 36 },
  loader: { marginTop: spacing[9] },
  listContent: { paddingBottom: spacing[6], flexGrow: 1 },
  caption: {
    flexDirection: "row",
    gap: spacing[3],
    padding: spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing[2],
  },
  error: { paddingHorizontal: spacing[4], paddingTop: spacing[3] },
  comment: {
    flexDirection: "row",
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  commentBody: { flex: 1, gap: 2 },
  reply: { paddingLeft: spacing[4] + 46, paddingVertical: spacing[2] },
  replyBtn: { alignSelf: "flex-start", marginTop: 2, paddingVertical: 2 },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  bold: { fontWeight: "700" },
  empty: { alignItems: "center", gap: spacing[2], marginTop: spacing[10] },
  emptyEmoji: { fontSize: 40 },
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    gap: spacing[3],
  },
  emojiRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing[2],
  },
  emoji: { fontSize: 24 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  inputPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.pill,
    paddingLeft: spacing[4],
    paddingRight: spacing[4],
    minHeight: 44,
  },
  input: { flex: 1, maxHeight: 100, paddingVertical: spacing[2] },
});
