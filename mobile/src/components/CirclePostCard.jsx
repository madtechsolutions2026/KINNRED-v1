import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { KinnredMark } from './KinnredMark';
import LinearGradient from 'react-native-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from './AppText';
import { AvatarStack, RingAvatar } from './RingAvatar';
import { Img as Image } from './Img';
import { ImpactFeedbackStyle, impactAsync } from '@/lib/haptics';
import { gradients, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

const QUICK = ['❤️', '🙌', '🔥', '😍'];

export function timeAgo(iso, long = false) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const unit = (n, short, word) =>
    long ? `${n} ${word}${n === 1 ? '' : 's'} ago` : `${n}${short}`;
  if (s < 60) return 'just now';
  if (s < 3600) return unit(Math.floor(s / 60), 'm', 'minute');
  if (s < 86400) return unit(Math.floor(s / 3600), 'h', 'hour');
  if (s < 604800) return unit(Math.floor(s / 86400), 'd', 'day');
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * Keep tall screenshots (e.g. 9:16) and wide photos readable without cutting
 * off edges or text. Clamped between 0.56 (9:16) and 2.1 (panoramic) so a
 * single image never takes over the entire feed scroll.
 */
function ratioOf(images) {
  const first = images?.[0];
  if (!first?.width || !first?.height) return 1;
  return Math.min(2.1, Math.max(0.56, first.width / first.height));
}

const nameOf = (p) => p?.displayName ?? `@${p?.publicShortId}`;

/**
 * A circle post, Instagram-style (D-087): ringed author picture, edge-to-edge
 * swipeable photos with double-tap like, heart / comment actions, "Liked by",
 * caption, a two-comment preview and an add-a-comment row. Short text-only
 * posts become a soft gradient card. Likes are optimistic; `onToggleLike`
 * returns a promise and the card rolls back if it fails.
 */
export const CirclePostCard = memo(function CirclePostCard({
  post,
  myAvatar,
  myName,
  onToggleLike,
  onOpenComments,
  onOpenProfile,
  onMenu,
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const images = post.images ?? [];
  const mediaH = Math.round(width / ratioOf(images));
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [liked, setLiked] = useState(post.likedByMe);
  const [likes, setLikes] = useState(post.likeCount ?? 0);
  const busy = useRef(false);

  // Keep in step when the feed reloads the post.
  const seen = useRef(post);
  if (seen.current !== post) {
    seen.current = post;
    if (liked !== post.likedByMe) setLiked(post.likedByMe);
    if (likes !== post.likeCount) setLikes(post.likeCount ?? 0);
  }

  const heartScale = useSharedValue(0);
  const btnScale = useSharedValue(1);
  const bigHeart = useAnimatedStyle(() => ({
    opacity: heartScale.value > 0 ? 1 : 0,
    transform: [{ scale: heartScale.value }, { rotate: `${(1 - heartScale.value) * -12}deg` }],
  }));
  const btnStyle = useAnimatedStyle(() => ({ transform: [{ scale: btnScale.value }] }));

  const setLike = useCallback(
    async (next) => {
      if (busy.current) return;
      busy.current = true;
      const prev = { liked, likes };
      setLiked(next);
      setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
      btnScale.value = withSequence(withSpring(1.35, { damping: 6 }), withSpring(1));
      try {
        const res = await onToggleLike(post, next);
        if (res && typeof res.likeCount === 'number') setLikes(res.likeCount);
      } catch {
        setLiked(prev.liked);
        setLikes(prev.likes);
      } finally {
        busy.current = false;
      }
    },
    [liked, likes, onToggleLike, post, btnScale],
  );

  const likeFromDoubleTap = useCallback(() => {
    void impactAsync(ImpactFeedbackStyle.Light);
    if (!liked) void setLike(true);
  }, [liked, setLike]);

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(260)
    .onEnd(() => {
      heartScale.value = withSequence(
        withSpring(1, { damping: 7, stiffness: 220 }),
        withDelay(420, withTiming(0, { duration: 180 })),
      );
      runOnJS(likeFromDoubleTap)();
    });

  const author = post.author;
  const body = post.body ?? '';
  const scheduled = post.scheduledFor && new Date(post.scheduledFor) > new Date();
  const textCard = images.length === 0 && body.length > 0 && body.length <= 220;
  const long = body.length > 125 || body.split('\n').length > 2;
  const others = likes - (post.likedBy?.length ? 1 : 0);

  const heartOverlay = (
    <Animated.View pointerEvents="none" style={[styles.bigHeart, bigHeart]}>
      <View style={styles.heartShadow}>
        <KinnredMark size={96} color="#FFFFFF" weight={6} />
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.post}>
      {/* header */}
      <View style={styles.head}>
        <RingAvatar
          uri={author.avatar}
          name={author.displayName}
          size={38}
          ring
          onPress={() => onOpenProfile(author.publicShortId)}
        />
        <Pressable style={styles.headText} onPress={() => onOpenProfile(author.publicShortId)}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {nameOf(author)}
          </AppText>
          {scheduled ? (
            <View style={styles.sched}>
              <Ionicons name="time-outline" size={11} color={colors.warning} />
              <AppText variant="caption" color="warning">
                Scheduled · {new Date(post.scheduledFor).toLocaleString()}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" color="textFaint">
              Circle admin
            </AppText>
          )}
        </Pressable>
        <Pressable onPress={() => onMenu(post)} hitSlop={12} accessibilityLabel="Post options">
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* media */}
      {images.length ? (
        <GestureDetector gesture={doubleTap}>
          <View style={{ width, height: mediaH }}>
            <FlatList
              data={images}
              keyExtractor={(i) => i.id}
              horizontal
              pagingEnabled
              bounces={false}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                setPage(Math.round(e.nativeEvent.contentOffset.x / width))
              }
              renderItem={({ item }) => (
                <Image
                  source={{ uri: item.url }}
                  style={{ width, height: mediaH, backgroundColor: colors.surfaceHover }}
                  contentFit="contain"
                  transition={200}
                />
              )}
            />
            {images.length > 1 ? (
              <View style={styles.counter}>
                <AppText style={styles.counterText}>
                  {page + 1}/{images.length}
                </AppText>
              </View>
            ) : null}
            {heartOverlay}
          </View>
        </GestureDetector>
      ) : textCard ? (
        <GestureDetector gesture={doubleTap}>
          <LinearGradient
            colors={gradients.vivid}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.textCard, { width, minHeight: width * 0.72 }]}
          >
            <AppText
              variant={body.length < 90 ? 'title' : 'headline'}
              align="center"
              style={styles.textCardText}
            >
              {body}
            </AppText>
            {heartOverlay}
          </LinearGradient>
        </GestureDetector>
      ) : null}

      {/* actions */}
      <View style={styles.actions}>
        <Pressable
          onPress={() => void setLike(!liked)}
          hitSlop={10}
          accessibilityLabel={liked ? 'Unlike' : 'Like'}
        >
          <Animated.View style={btnStyle}>
            <KinnredMark size={26} color={liked ? colors.heart : colors.text} weight={2.2} filled={liked} />
          </Animated.View>
        </Pressable>
        <Pressable onPress={() => onOpenComments(post)} hitSlop={10} accessibilityLabel="Comments">
          <Ionicons name="chatbubble-outline" size={25} color={colors.text} style={styles.flip} />
        </Pressable>
        <View style={styles.flex} />
        {images.length > 1 ? (
          <View style={styles.dots}>
            {images.map((img, i) => (
              <View
                key={img.id}
                style={[
                  styles.dot,
                  i === page
                    ? { backgroundColor: colors.brand, width: 14 }
                    : { backgroundColor: colors.border },
                ]}
              />
            ))}
          </View>
        ) : null}
        <View style={styles.flex} />
        <View style={styles.actionSpacer} />
      </View>

      <View style={styles.body}>
        {/* liked by */}
        {likes > 0 ? (
          <View style={styles.likedRow}>
            <AvatarStack people={post.likedBy} size={18} />
            <AppText variant="footnote" style={styles.likedText}>
              {post.likedBy?.length ? (
                <>
                  Liked by{' '}
                  <AppText variant="footnote" style={styles.bold}>
                    {nameOf(post.likedBy[0])}
                  </AppText>
                  {others > 0 ? (
                    <>
                      {' '}
                      and{' '}
                      <AppText variant="footnote" style={styles.bold}>
                        {others} {others === 1 ? 'other' : 'others'}
                      </AppText>
                    </>
                  ) : null}
                </>
              ) : (
                <AppText variant="footnote" style={styles.bold}>
                  {likes} {likes === 1 ? 'like' : 'likes'}
                </AppText>
              )}
            </AppText>
          </View>
        ) : null}

        {/* caption (skipped when the text already is the card) */}
        {body && !textCard ? (
          <Pressable onPress={() => setExpanded(true)} disabled={!long || expanded}>
            <AppText variant="body" numberOfLines={expanded ? undefined : 2}>
              <AppText variant="bodyStrong">{nameOf(author)} </AppText>
              {body}
            </AppText>
            {long && !expanded ? (
              <AppText variant="footnote" color="textFaint">
                more
              </AppText>
            ) : null}
          </Pressable>
        ) : null}

        {/* comments preview */}
        {post.commentCount > 2 ? (
          <Pressable onPress={() => onOpenComments(post)} hitSlop={4}>
            <AppText variant="footnote" color="textFaint">
              View all {post.commentCount} comments
            </AppText>
          </Pressable>
        ) : null}
        {(post.commentsPreview ?? []).map((c) => (
          <Pressable key={c.id} onPress={() => onOpenComments(post)}>
            <AppText variant="footnote" numberOfLines={2}>
              <AppText variant="footnote" style={styles.bold}>
                {nameOf(c.author)}{' '}
              </AppText>
              {c.body}
            </AppText>
          </Pressable>
        ))}

        {/* add a comment */}
        <Pressable style={styles.addRow} onPress={() => onOpenComments(post, { focus: true })}>
          <RingAvatar uri={myAvatar} name={myName} size={26} />
          <AppText variant="footnote" color="textFaint" style={styles.flex}>
            Add a comment…
          </AppText>
          {QUICK.map((e) => (
            <Pressable
              key={e}
              onPress={() => onOpenComments(post, { focus: true, emoji: e })}
              hitSlop={4}
            >
              <AppText style={styles.quick}>{e}</AppText>
            </Pressable>
          ))}
        </Pressable>

        <AppText style={[styles.when, { color: colors.textFaint }]}>
          {timeAgo(post.createdAt, true).toUpperCase()}
        </AppText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  post: { marginBottom: spacing[7] },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[3],
  },
  headText: { flex: 1 },
  sched: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  counter: {
    position: 'absolute',
    top: spacing[4],
    right: spacing[4],
    backgroundColor: 'rgba(20,20,20,0.6)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  counterText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  bigHeart: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  heartShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  textCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[9],
  },
  textCardText: { color: '#FFFFFF' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[5],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
  },
  flip: { transform: [{ scaleX: -1 }] },
  flex: { flex: 1 },
  actionSpacer: { width: 53 },
  dots: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  body: { paddingHorizontal: spacing[4], paddingTop: spacing[3], gap: 5 },
  likedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  likedText: { flex: 1 },
  bold: { fontWeight: '700' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: 4 },
  quick: { fontSize: 15 },
  when: { fontSize: 10, letterSpacing: 0.4, marginTop: 2 },
});
