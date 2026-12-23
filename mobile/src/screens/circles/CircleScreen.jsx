import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { API_ORIGIN } from '@/lib/api';
import { useFocusEffect, useLocalSearchParams, useRouter } from '@/lib/router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { BackButton } from '@/components/BackButton';
import { CirclePostComposer } from '@/components/CirclePostComposer';
import { CirclePostCard } from '@/components/CirclePostCard';
import { RingAvatar } from '@/components/RingAvatar';
import { useProfile } from '@/lib/profile';
import { ReportSheet } from '@/components/ReportSheet';
import { useCircles } from '@/lib/circles';
import { onRealtime } from '@/lib/realtime';
import {
  getCircle,
  getPosts,
  getPost,
  getInviteLink,
  resetInviteLink,
  likePost,
  deletePost,
  joinCircle,
  requestToJoin,
  acceptInvite,
  leaveCircle,
  CATEGORY_LABELS,
  TIER_LABELS,
} from '@/lib/circles-api';
import { ApiError } from '@/lib/api';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

export default function CircleDetailScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { shortId } = useLocalSearchParams();
  const { reload: reloadCircles, markSeen } = useCircles();

  const [circle, setCircle] = useState(null);
  const [posts, setPosts] = useState([]);
  const [reportTarget, setReportTarget] = useState(null);
  const { profile: me } = useProfile();
  const myAvatar = me?.photos?.[0]?.url ?? me?.aesthetics?.[0]?.url ?? null;
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

  const isMember = circle?.viewer.membershipStatus === 'ACTIVE';

  const load = useCallback(async () => {
    if (!shortId) return;
    try {
      const c = await getCircle(shortId);
      setCircle(c);
      setError(null);
      if (c.viewer.membershipStatus === 'ACTIVE') {
        const p = await getPosts(shortId, { limit: 20 });
        setPosts(p.posts);
        setCursor(p.nextCursor);
      } else {
        setPosts([]);
      }
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? 'This circle isn’t available.'
          : e instanceof ApiError
          ? e.message
          : 'Couldn’t load the circle.',
      );
    } finally {
      setLoading(false);
    }
  }, [shortId]);

  useEffect(() => {
    void load();
    if (shortId) markSeen(shortId);
  }, [load, shortId, markSeen]);

  // live posts for this circle
  useEffect(() => {
    if (!shortId) return;
    const off = onRealtime('circle:post:new', (e) => {
      if (e.circle.publicShortId !== shortId) return;
      // The live event carries the post without photo links: fetch the full
      // post (photos, likes, comments) and fall back to the event's copy.
      getPost(shortId, e.post.id)
        .catch(() => e.post)
        .then((full) =>
          setPosts((cur) => (cur.some((p) => p.id === full.id) ? cur : [full, ...cur])),
        );
      markSeen(shortId);
    });
    return off;
  }, [shortId, markSeen]);

  const act = useCallback(
    async (fn) => {
      setBusy(true);
      setError(null);
      try {
        await fn();
        await Promise.all([load(), reloadCircles()]);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Something went wrong.');
      } finally {
        setBusy(false);
      }
    },
    [load, reloadCircles],
  );

  const onLeave = useCallback(() => {
    if (!shortId || !circle) return;
    const dissolves = circle.viewer.isAdmin && circle.memberCount <= 1;
    Alert.alert(
      circle.viewer.membershipStatus === 'INVITED'
        ? 'Decline invite?'
        : circle.viewer.membershipStatus === 'PENDING'
        ? 'Withdraw request?'
        : dissolves
        ? 'Leave and dissolve circle?'
        : `Leave ${circle.name}?`,
      dissolves ? 'You’re the only member — leaving deletes the circle.' : undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () =>
            void act(async () => {
              await leaveCircle(shortId);
              router.back();
            }),
        },
      ],
    );
  }, [shortId, circle, act, router]);

  const loadMore = useCallback(async () => {
    if (!shortId || !cursor) return;
    try {
      const p = await getPosts(shortId, { cursor, limit: 20 });
      setPosts((cur) => {
        const seen = new Set(cur.map((x) => x.id));
        return [...cur, ...p.posts.filter((x) => !seen.has(x.id))];
      });
      setCursor(p.nextCursor);
    } catch {
      setCursor(null);
    }
  }, [shortId, cursor]);

  const onToggleLike = useCallback(
    async (post, like) => {
      const res = await likePost(shortId, post.id, like);
      setPosts((cur) =>
        cur.map((p) =>
          p.id === post.id ? { ...p, likedByMe: like, likeCount: res.likeCount } : p,
        ),
      );
      return res;
    },
    [shortId],
  );

  const openPostMenu = useCallback(
    (post) => {
      const canDelete = post.mine || circle?.viewer?.isAdmin;
      const buttons = [];
      if (!post.mine) {
        buttons.push({
          text: 'Report post',
          onPress: () => setReportTarget({ type: 'CIRCLE_POST', id: post.id, label: 'this post' }),
        });
      }
      if (canDelete) {
        buttons.push({
          text: 'Delete post',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Delete this post?', 'Its photos, likes and comments are removed too.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () =>
                  void act(async () => {
                    await deletePost(shortId, post.id);
                    setPosts((cur) => cur.filter((p) => p.id !== post.id));
                  }),
              },
            ]),
        });
      }
      buttons.push({ text: 'Cancel', style: 'cancel' });
      Alert.alert('Post', undefined, buttons);
    },
    [act, shortId, circle?.viewer?.isAdmin],
  );

  const openComments = useCallback(
    (post, opts = {}) =>
      router.push({
        pathname: `/circles/${shortId}/posts/${post.id}`,
        params: { focus: !!opts.focus, emoji: opts.emoji ?? '' },
      }),
    [router, shortId],
  );

  const openProfile = useCallback(
    (personId) => router.push(`/circles/${shortId}/people/${encodeURIComponent(personId)}`),
    [router, shortId],
  );

  // Coming back from the comments screen: refresh counts and previews.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      getPosts(shortId, { limit: 20 })
        .then((p) =>
          setPosts((cur) => {
            const fresh = new Map(p.posts.map((x) => [x.id, x]));
            const merged = cur.map((x) => fresh.get(x.id) ?? x);
            const known = new Set(cur.map((x) => x.id));
            return [...p.posts.filter((x) => !known.has(x.id)), ...merged];
          }),
        )
        .catch(() => {});
    }, [shortId]),
  );

  // D-090: share the circle's invite link (admins). Anyone with it can join,
  // on every tier; "Reset link" makes the old one stop working.
  const shareInvite = useCallback(
    async (code) => {
      const pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
      await Share.share({
        message:
          `Join "${circle?.name ?? 'my circle'}" on Kinnred 👋\n` +
          `${API_ORIGIN}/c/${code}\n\n` +
          `Or open Kinnred → Circles → Join with code: ${pretty}`,
      });
    },
    [circle?.name],
  );

  const openInvite = useCallback(() => {
    Alert.alert(
      'Invite people',
      'Anyone with the link joins this circle straight away. Reset it any time to stop the old link working.',
      [
        {
          text: 'Share invite link',
          onPress: () =>
            void act(async () => {
              const { code } = await getInviteLink(shortId);
              await shareInvite(code);
            }),
        },
        {
          text: 'Reset link',
          style: 'destructive',
          onPress: () =>
            void act(async () => {
              const { code } = await resetInviteLink(shortId);
              Alert.alert('New link ready', 'The old link no longer works.', [
                { text: 'Share new link', onPress: () => void shareInvite(code) },
                { text: 'Done' },
              ]);
            }),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  }, [act, shareInvite, shortId]);

  if (loading && !circle) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.textMuted} />
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <BackButton />
        <AppText color="danger" align="center" style={styles.pad}>
          {error ?? 'This circle isn’t available.'}
        </AppText>
      </SafeAreaView>
    );
  }

  const status = circle.viewer.membershipStatus;

  const header = (
    <View>
      <View style={styles.hero}>
        <AppText variant="title">{circle.name}</AppText>
        <View style={styles.metaRow}>
          <TierChip tier={circle.tier} />
          <AppText variant="subhead" color="textMuted">
            {CATEGORY_LABELS[circle.category]} · {circle.memberCount}{' '}
            {circle.memberCount === 1 ? 'member' : 'members'}
          </AppText>
        </View>
        {circle.description ? (
          <AppText variant="body" color="textMuted" style={styles.desc}>
            {circle.description}
          </AppText>
        ) : null}
      </View>

      {/* membership CTA */}
      <View style={styles.cta}>
        {status === null ? (
          circle.tier === 'INVITE_ONLY' ? (
            <Button
              label="Request to join"
              loading={busy}
              onPress={() => void act(() => requestToJoin(circle.publicShortId))}
            />
          ) : (
            <Button
              label="Join circle"
              loading={busy}
              onPress={() => void act(() => joinCircle(circle.publicShortId))}
            />
          )
        ) : status === 'INVITED' ? (
          <View style={styles.ctaRow}>
            <View style={styles.half}>
              <Button label="Decline" variant="secondary" onPress={onLeave} />
            </View>
            <View style={styles.half}>
              <Button
                label="Accept invite"
                loading={busy}
                onPress={() => void act(() => acceptInvite(circle.publicShortId))}
              />
            </View>
          </View>
        ) : status === 'PENDING' ? (
          <View style={styles.ctaRow}>
            <View style={styles.half}>
              <Button label="Request pending" variant="secondary" disabled onPress={() => {}} />
            </View>
            <View style={styles.half}>
              <Button label="Withdraw" variant="ghost" onPress={onLeave} />
            </View>
          </View>
        ) : (
          // ACTIVE
          <View style={styles.memberBar}>
            <MemberAction
              icon="chatbubbles-outline"
              label="Chat"
              disabled={!circle.chatEnabled}
              onPress={() => router.push(`/circles/${circle.publicShortId}/chat`)}
            />
            <MemberAction
              icon="people-outline"
              label="Members"
              onPress={() => router.push(`/circles/${circle.publicShortId}/members`)}
            />
            {circle.viewer.isAdmin ? (
              <MemberAction
                icon="create-outline"
                label="Post"
                onPress={() => setComposerOpen(true)}
              />
            ) : null}
            {circle.viewer.isAdmin ? (
              <MemberAction icon="link-outline" label="Invite" onPress={openInvite} />
            ) : null}
          </View>
        )}
      </View>

      {error ? (
        <AppText variant="footnote" color="danger" style={styles.err}>
          {error}
        </AppText>
      ) : null}

      {isMember && circle.viewer.isAdmin ? (
        <Pressable
          onPress={() => setComposerOpen(true)}
          style={[
            styles.sharePrompt,
            { borderColor: colors.border, backgroundColor: colors.surface },
          ]}
        >
          <RingAvatar uri={myAvatar} name={me?.displayName} size={34} ring />
          <AppText variant="body" color="textFaint" style={styles.sharePromptText}>
            Share a moment with {circle.name}…
          </AppText>
          <Ionicons name="images-outline" size={22} color={colors.brand} />
        </Pressable>
      ) : null}

      {isMember ? (
        <AppText variant="overline" color="textFaint" style={styles.feedLabel}>
          Posts
        </AppText>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <BackButton />
        <View style={styles.topActions}>
          {!circle.viewer.isAdmin ? (
            <Pressable
              onPress={() =>
                setReportTarget({ type: 'CIRCLE', id: circle.publicShortId, label: circle.name })
              }
              hitSlop={10}
              accessibilityLabel="Report this circle"
            >
              <Ionicons name="flag-outline" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
          {status === 'ACTIVE' ? (
            <Pressable onPress={onLeave} hitSlop={10}>
              <AppText variant="subhead" color="textMuted">
                Leave
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={isMember ? posts : []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={<View style={styles.headerPad}>{header}</View>}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={colors.textMuted}
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          isMember ? (
            <AppText variant="footnote" color="textFaint" style={styles.pad}>
              No posts yet.
              {circle.viewer.isAdmin ? ' Share the first update.' : ''}
            </AppText>
          ) : null
        }
        renderItem={({ item }) => (
          <CirclePostCard
            post={item}
            onToggleLike={onToggleLike}
            myAvatar={myAvatar}
            myName={me?.displayName}
            onOpenComments={openComments}
            onOpenProfile={openProfile}
            onMenu={openPostMenu}
          />
        )}
      />

      <ReportSheet
        visible={!!reportTarget}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />

      <CirclePostComposer
        visible={composerOpen}
        circleShortId={circle.publicShortId}
        onClose={() => setComposerOpen(false)}
        onPosted={(post) => {
          setComposerOpen(false);
          if (!post.scheduledFor || new Date(post.scheduledFor) <= new Date()) {
            setPosts((cur) => [post, ...cur]);
          } else {
            void load();
          }
        }}
      />
    </SafeAreaView>
  );
}

function TierChip({ tier }) {
  const { colors } = useTheme();
  if (tier === 'OPEN') return null;
  return (
    <View style={[styles.tierChip, { borderColor: colors.border }]}>
      <Ionicons
        name={tier === 'INCOGNITO' ? 'eye-off-outline' : 'lock-closed-outline'}
        size={12}
        color={colors.textMuted}
      />
      <AppText variant="caption" color="textMuted">
        {TIER_LABELS[tier]}
      </AppText>
    </View>
  );
}

function MemberAction({ icon, label, onPress, disabled }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.memberAction,
        {
          backgroundColor: pressed ? colors.surfaceHover : colors.surface,
          borderColor: colors.border,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[6] },
  pad: { paddingHorizontal: spacing[6], paddingVertical: spacing[6] },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing[5] },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[6],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
  },
  list: { paddingBottom: spacing[10] },
  headerPad: { paddingHorizontal: spacing[6] },
  sharePrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    paddingRight: spacing[4],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    marginBottom: spacing[5],
  },
  sharePromptText: { flex: 1 },
  hero: { gap: spacing[3], marginBottom: spacing[5] },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' },
  tierChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing[3],
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  desc: { marginTop: spacing[2] },
  cta: { marginBottom: spacing[5] },
  ctaRow: { flexDirection: 'row', gap: spacing[3] },
  half: { flex: 1 },
  memberBar: { flexDirection: 'row', gap: spacing[3] },
  memberAction: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing[4],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  err: { marginBottom: spacing[4] },
  feedLabel: { marginBottom: spacing[3] },
  post: {
    padding: spacing[4],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: spacing[3],
  },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  postAuthor: { flex: 1 },
  schedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
