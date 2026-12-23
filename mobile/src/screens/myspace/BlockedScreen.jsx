import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ApiError } from '@/lib/api';
import { listBlocked, unblockUser } from '@/lib/pings-api';
import { usePings } from '@/lib/pings';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

function blockedAgo(iso) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'Blocked today';
  if (days === 1) return 'Blocked yesterday';
  if (days < 30) return `Blocked ${days} days ago`;
  return `Blocked ${new Date(iso).toLocaleDateString()}`;
}

/**
 * People you have blocked, with Unblock. A block hides both of you from each
 * other everywhere, so this list is the only place to undo one.
 */
export default function BlockedScreen() {
  const { colors } = useTheme();
  const pings = usePings();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listBlocked());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t load your blocked list.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function confirmUnblock(person) {
    const name = person.displayName || 'this person';
    Alert.alert(
      `Unblock ${name}?`,
      'You’ll be able to see each other again in the Grid and Circles. Old pings and chats don’t come back.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: async () => {
            setBusy(person.publicShortId);
            try {
              await unblockUser(person.publicShortId);
              setItems((cur) => cur.filter((p) => p.publicShortId !== person.publicShortId));
              void pings?.reload?.();
            } catch (e) {
              Alert.alert('Couldn’t unblock', e instanceof ApiError ? e.message : 'Try again.');
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.gutter}>
        <ScreenHeader title="Blocked people" />
      </View>
      {items === null && !error ? (
        <ActivityIndicator color={colors.brand} style={styles.loader} />
      ) : (
        <FlatList
          data={items ?? []}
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
            error ? (
              <AppText variant="footnote" color="danger" style={styles.error}>
                {error}
              </AppText>
            ) : null
          }
          ListEmptyComponent={
            error ? null : (
              <View style={styles.empty}>
                <Ionicons name="shield-checkmark-outline" size={44} color={colors.textFaint} />
                <AppText variant="bodyStrong">No one blocked</AppText>
                <AppText variant="footnote" color="textMuted" style={styles.emptyText}>
                  People you block from a chat or profile show up here, and you can unblock them
                  anytime.
                </AppText>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Avatar name={item.displayName} size={44} />
              <View style={styles.rowText}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {item.displayName || 'Kinnred user'}
                </AppText>
                <AppText variant="caption" color="textFaint">
                  {blockedAgo(item.blockedAt)}
                </AppText>
              </View>
              <Button
                label="Unblock"
                variant="secondary"
                fullWidth={false}
                loading={busy === item.publicShortId}
                disabled={!!busy}
                onPress={() => confirmUnblock(item)}
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  gutter: { paddingHorizontal: spacing[6] },
  loader: { marginTop: spacing[10] },
  list: { padding: spacing[6], gap: spacing[3], flexGrow: 1 },
  error: { marginBottom: spacing[3] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  rowText: { flex: 1, gap: 2 },
  empty: { alignItems: 'center', gap: spacing[3], marginTop: spacing[10] },
  emptyText: { textAlign: 'center', maxWidth: 280 },
});
