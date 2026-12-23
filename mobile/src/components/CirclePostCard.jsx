import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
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
import { Avatar } from './Avatar';
import { Img as Image } from './Img';
import { ImpactFeedbackStyle, impactAsync } from '@/lib/haptics';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

const HEART = '#FF3040';
const CARD_GUTTER = spacing[5];

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Instagram keeps photos between 4:5 portrait and 1.91:1 landscape. */
function ratioOf(images) {
  const first = images?.[0];
  if (!first?.width || !first?.height) return 4 / 5;
  return Math.min(1.91, Math.max(0.8, first.width / first.height));
}

/**
 * A circle post in the Instagram style (D-087): author, swipeable photos with
 * double-tap to like, like / comment actions, caption and a comments link.
 * Likes are optimistic; `onToggleLike` returns a promise and the card rolls
 * back if it fails.
 */
export const CirclePostCard = memo(function CirclePostCard({
  post,
  onToggleLike,
  onOpenComments,
  onMenu,
}) {
  const { colors } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const mediaW = screenW - CARD_GUTTER * 2;
  const images = post.images ?? [];
  const mediaH = Math.round(mediaW / ratioOf(images));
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
    transform: [{ scale: heartScale.value }],
  }));
  const btnStyle = useAnimatedStyle(() => ({ transform: [{ scale: btnScale.value }] }));

  const setLike = useCallback(
    async (next) => {
      if (busy.current) return;
      busy.current = true;
      const prev = { liked, likes };
      setLiked(next);
      setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
      btnScale.value = withSequence(withSpring(1.3, { damping: 8 }), withSpring(1));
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
        withDelay(380, withTiming(0, { duration: 180 })),
      );
      runOnJS(likeFromDoubleTap)();
    });

  const name = post.author.displayName ?? `@${post.author.publicShortId}`;
  const scheduled = post.scheduledFor && new Date(post.scheduledFor) > new Date();
  const long = (post.body ?? '').length > 140 || (post.body ?? '').split('\n').length > 3;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Avatar name={post.author.displayName} size={34} />
        <View style={styles.headText}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {name}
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
              {timeAgo(post.createdAt)}
            </AppText>
          )}
        </View>
        {onMenu ? (
          <Pressable onPress={() => onMenu(post)} hitSlop={10} accessibilityLabel="Post options">
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {images.length ? (
        <GestureDetector gesture={doubleTap}>
          <View style={{ width: mediaW, height: mediaH }}>
            <FlatList
              data={images}
              keyExtractor={(i) => i.id}
              horizontal
              pagingEnabled
              bounces={false}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                setPage(Math.round(e.nativeEvent.contentOffset.x / mediaW))
              }
              renderItem={({ item }) => (
                <Image
                  source={{ uri: item.url }}
                  style={{ width: mediaW, height: mediaH, backgroundColor: colors.surfaceHover }}
                  contentFit="cover"
                  transition={180}
                />
              )}
            />
            {images.length > 1 ? (
              <View style={styles.counter}>
                <AppText variant="caption" style={styles.counterText}>
                  {page + 1}/{images.length}
                </AppText>
              </View>
            ) : null}
            <Animated.View pointerEvents="none" style={[styles.bigHeart, bigHeart]}>
              <Ionicons name="heart" size={96} color="#FFFFFF" style={styles.heartShadow} />
            </Animated.View>
          </View>
        </GestureDetector>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={() => void setLike(!liked)}
          hitSlop={8}
          accessibilityLabel={liked ? 'Unlike' : 'Like'}
        >
          <Animated.View style={btnStyle}>
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={27}
              color={liked ? HEART : colors.text}
            />
          </Animated.View>
        </Pressable>
        <Pressable onPress={() => onOpenComments(post)} hitSlop={8} accessibilityLabel="Comments">
          <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.flex} />
        {images.length > 1 ? (
          <View style={styles.dots}>
            {images.map((img, i) => (
              <View
                key={img.id}
                style={[styles.dot, { backgroundColor: i === page ? colors.brand : colors.border }]}
              />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        {likes > 0 ? (
          <AppText variant="bodyStrong">
            {likes} {likes === 1 ? 'like' : 'likes'}
          </AppText>
        ) : null}
        {post.body ? (
          <Pressable onPress={() => setExpanded(true)} disabled={!long || expanded}>
            <AppText variant="body" numberOfLines={expanded ? undefined : 3}>
              <AppText variant="bodyStrong">{name} </AppText>
              {post.body}
            </AppText>
            {long && !expanded ? (
              <AppText variant="footnote" color="textFaint">
                more
              </AppText>
            ) : null}
          </Pressable>
        ) : null}
        <Pressable onPress={() => onOpenComments(post)} hitSlop={4}>
          <AppText variant="footnote" color="textMuted">
            {post.commentCount > 0
              ? `View ${
                  post.commentCount === 1 ? '1 comment' : `all ${post.commentCount} comments`
                }`
              : 'Add a comment…'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    marginHorizontal: CARD_GUTTER,
    marginBottom: spacing[6],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  headText: { flex: 1 },
  sched: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  counter: {
    position: 'absolute',
    top: spacing[3],
    right: spacing[3],
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: 3,
  },
  counterText: { color: '#FFFFFF' },
  bigHeart: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartShadow: {
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 4 },
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[5],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
  },
  flex: { flex: 1 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  body: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[5],
    gap: spacing[2],
  },
});
