import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/BackButton';
import { KinnredMark } from '@/components/KinnredMark';
import { RingAvatar } from '@/components/RingAvatar';
import { timeAgo } from '@/components/CirclePostCard';
import { ApiError } from '@/lib/api';
import { useRouter } from '@/lib/router';
import { getMyLikes, getMySentLikes, likeProfile } from '@/lib/users-api';
import { gradients, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

/**
 * Likes (D-091), opened from the logo on the Grid.
 * Two tabs:
 *   - Liked you: people who liked your profile (like them back or open)
 *   - You liked: profiles you have liked (open or remove your like)
 */
export default function LikesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [tab, setTab] = useState('received'); // 'received' | 'sent'
  const [received, setReceived] = useState(null);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rec, snt] = await Promise.all([
        getMyLikes(),
        getMySentLikes().catch(() => []),
      ]);
      setReceived(rec);
      setSent(snt);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t load your likes.');
      setReceived((cur) => cur ?? []);
      setSent((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function likeBack(person) {
    const next = !person.likedBack;
    setReceived((cur) =>
      cur.map((p) => (p.publicShortId === person.publicShortId ? { ...p, likedBack: next } : p)),
    );
    try {
      await likeProfile(person.publicShortId, next);
      if (next) {
        setSent((cur) => {
          const list = cur ?? [];
          if (list.some((p) => p.publicShortId === person.publicShortId)) return list;
          return [
            { ...person, likedAt: new Date().toISOString(), likedBack: true },
            ...list,
          ];
        });
      } else {
        setSent((cur) => (cur ?? []).filter((p) => p.publicShortId !== person.publicShortId));
      }
    } catch {
      setReceived((cur) =>
        cur.map((p) => (p.publicShortId === person.publicShortId ? { ...p, likedBack: !next } : p)),
      );
    }
  }

  async function unlikeSent(person) {
    setSent((cur) => (cur ?? []).filter((p) => p.publicShortId !== person.publicShortId));
    setReceived((cur) =>
      (cur ?? []).map((p) =>
        p.publicShortId === person.publicShortId ? { ...p, likedBack: false } : p,
      ),
    );
    try {
      await likeProfile(person.publicShortId, false);
    } catch {
      void load();
    }
  }

  const items = tab === 'received' ? received : sent;
  const newCount = (received ?? []).filter((p) => p.isNew).length;

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <BackButton />
        <AppText variant="headline" style={styles.headerTitle}>
          Likes
        </AppText>
        <View style={styles.headerSide} />
      </View>

      <View
        style={[
          styles.tabs,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {[
          { key: 'received', label: received?.length ? `Liked you · ${received.length}` : 'Liked you' },
          { key: 'sent', label: sent?.length ? `You liked · ${sent.length}` : 'You liked' },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(t.key)}
              style={[
                styles.tab,
                active && { backgroundColor: colors.brand },
              ]}
            >
              <AppText
                variant="footnote"
                style={{
                  color: active ? '#FFFFFF' : colors.textMuted,
                  fontWeight: active ? '700' : '600',
                }}
              >
                {t.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {items === null ? (
        <ActivityIndicator color={colors.brand} style={styles.loader} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.publicShortId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.brand}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <>
              <LinearGradient
                colors={gradients.brand}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.hero}
              >
                <KinnredMark size={40} color="#FFFFFF" weight={2.5} />
                <View style={styles.flex}>
                  <AppText variant="title" style={styles.white}>
                    {tab === 'received'
                      ? items.length === 0
                        ? 'No likes yet'
                        : `${items.length} ${
                            items.length === 1 ? 'person likes' : 'people like'
                          } you`
                      : items.length === 0
                        ? 'No liked profiles yet'
                        : `You liked ${items.length} ${
                            items.length === 1 ? 'profile' : 'profiles'
                          }`}
                  </AppText>
                  <AppText variant="footnote" style={styles.whiteSoft}>
                    {tab === 'received'
                      ? newCount > 0
                        ? `${newCount} new since you last looked`
                        : 'Liking someone never unlocks their photos.'
                      : 'Tap anyone to view their profile, or tap the heart to unlike.'}
                  </AppText>
                </View>
              </LinearGradient>
              {error ? (
                <AppText variant="footnote" color="danger" style={styles.error}>
                  {error}
                </AppText>
              ) : null}
            </>
          }
          ListEmptyComponent={
            error ? null : (
              <View style={styles.empty}>
                <AppText style={styles.emptyEmoji}>{tab === 'received' ? '💛' : '✨'}</AppText>
                <AppText variant="footnote" color="textMuted" align="center">
                  {tab === 'received'
                    ? 'When someone likes your profile they’ll show up here, and you’ll get a notification.'
                    : 'Profiles you like on the Grid will show up here.'}
                </AppText>
              </View>
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/grid/${item.publicShortId}`)}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: pressed ? colors.surfaceHover : colors.surface,
                  borderColor: tab === 'received' && item.isNew ? colors.brand : colors.border,
                },
              ]}
            >
              <RingAvatar
                uri={item.avatar}
                name={item.displayName}
                size={52}
                ring={tab === 'received' && item.isNew}
              />
              <View style={styles.flex}>
                <View style={styles.nameRow}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {item.displayName ?? 'Someone'}
                    {item.age ? `, ${item.age}` : ''}
                  </AppText>
                  {item.isVerified ? (
                    <Ionicons name="shield-checkmark" size={14} color={colors.brand} />
                  ) : null}
                </View>
                <AppText variant="footnote" color="textMuted">
                  {tab === 'received'
                    ? `${item.isNew ? 'New · ' : ''}liked you ${timeAgo(item.likedAt, true)}`
                    : item.likedBack
                      ? `Mutual like · ${timeAgo(item.likedAt, true)}`
                      : `Liked ${timeAgo(item.likedAt, true)}`}
                </AppText>
              </View>
              <Pressable
                onPress={() => void (tab === 'received' ? likeBack(item) : unlikeSent(item))}
                hitSlop={10}
                accessibilityLabel={
                  tab === 'received'
                    ? item.likedBack
                      ? 'Remove your like'
                      : 'Like back'
                    : 'Remove your like'
                }
                style={[
                  styles.likeBack,
                  {
                    backgroundColor:
                      tab === 'sent' || item.likedBack ? colors.heart : colors.brandSoft,
                  },
                ]}
              >
                <KinnredMark
                  size={20}
                  color={tab === 'sent' || item.likedBack ? '#FFFFFF' : colors.heart}
                  weight={2}
                  filled={tab === 'sent' || item.likedBack}
                />
              </Pressable>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  headerSide: { width: 36 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: spacing[5],
    marginBottom: spacing[2],
    padding: 4,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  loader: { marginTop: spacing[10] },
  list: { padding: spacing[5], gap: spacing[3], paddingBottom: spacing[10] },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[5],
    borderRadius: radius.lg,
    marginBottom: spacing[3],
  },
  white: { color: '#FFFFFF' },
  whiteSoft: { color: 'rgba(255,255,255,0.85)' },
  error: { marginBottom: spacing[3] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  likeBack: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: spacing[3],
    marginTop: spacing[8],
    paddingHorizontal: spacing[6],
  },
  emptyEmoji: { fontSize: 40 },
});
