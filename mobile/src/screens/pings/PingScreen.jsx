import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from '@/lib/router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { BackButton } from '@/components/BackButton';
import { ReportSheet } from '@/components/ReportSheet';
import { usePings } from '@/lib/pings';
import { onRealtime } from '@/lib/realtime';
import {
  blockUser,
  getThread,
  markThreadRead,
  sendChatMessage,
  sendMessage,
  unblockUser,
  unsendMessage,
} from '@/lib/pings-api';
import ImageCropPicker from 'react-native-image-crop-picker';
import { Img as Image } from '@/components/Img';
import { uploadProfilePhoto, waitForProcessing } from '@/lib/media-api';
import { ApiError } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';
import { KeyboardAware } from '@/components/KeyboardAware';

const PAGE = 40;

export default function ThreadScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { pingId } = useLocalSearchParams();
  const {
    requests,
    chats,
    reload: reloadPings,
    accept: acceptPingCtx,
    reject: rejectPingCtx,
    markChatRead,
  } = usePings();

  const request = requests.find((r) => r.pingId === pingId);
  const chat = chats.find((c) => c.pingId === pingId);
  const counterpart = request?.from ?? chat?.with ?? null;
  const name = counterpart?.displayName ?? `@${counterpart?.publicShortId ?? '…'}`;

  const [mode, setMode] = useState('loading');
  const [messages, setMessages] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadFirst = useCallback(async () => {
    if (!pingId) return;
    try {
      const t = await getThread(pingId, { limit: PAGE });
      setMessages(t.messages);
      setCursor(t.nextCursor);
      setMode('chat');
      setError(null);
      void markThreadRead(pingId).then(() => markChatRead(pingId));
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        // Still a pending request. Make sure the provider has it so the
        // request pane can show the opening message.
        setMode('request');
        void reloadPings();
      } else if (e instanceof ApiError && e.status === 404) {
        setMode('unavailable');
      } else {
        setError(e instanceof ApiError ? e.message : 'Couldn’t load the chat.');
        setMode('unavailable');
      }
    }
  }, [pingId, markChatRead, reloadPings]);

  // Always attempt to load the thread. A 403 means it's still a pending
  // request (→ request mode); anything else resolves to the chat.
  useEffect(() => {
    void loadFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pingId]);

  // live: new messages + read receipts for THIS thread
  useEffect(() => {
    if (!pingId) return;
    const offNew = onRealtime('message:new', (m) => {
      if (m.pingId !== pingId) return;
      setMessages((cur) =>
        cur.some((x) => x.messageId === m.messageId)
          ? cur
          : [
              {
                messageId: m.messageId,
                body: m.body,
                image: m.image ?? null,
                deleted: false,
                sentByMe: false,
                sentAt: m.sentAt,
                read: false,
              },
              ...cur,
            ],
      );
      void markThreadRead(pingId).then(() => markChatRead(pingId));
    });
    const offRead = onRealtime('message:read', (m) => {
      if (m.pingId !== pingId) return;
      setMessages((cur) => cur.map((x) => (x.sentByMe ? { ...x, read: true } : x)));
    });
    const offAccepted = onRealtime('ping:accepted', (m) => {
      if (m.pingId === pingId) void loadFirst();
    });
    // D-091: the other person unsent a message.
    const offDeleted = onRealtime('message:deleted', (m) => {
      if (m.pingId !== pingId) return;
      setMessages((cur) =>
        cur.map((x) =>
          x.messageId === m.messageId ? { ...x, deleted: true, body: null, image: null } : x,
        ),
      );
    });
    return () => {
      offNew();
      offRead();
      offAccepted();
      offDeleted();
    };
  }, [pingId, markChatRead, loadFirst]);

  const loadMore = useCallback(async () => {
    if (!pingId || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const t = await getThread(pingId, { cursor, limit: PAGE });
      setMessages((cur) => {
        const seen = new Set(cur.map((x) => x.messageId));
        return [...cur, ...t.messages.filter((x) => !seen.has(x.messageId))];
      });
      setCursor(t.nextCursor);
    } catch {
      /* keep what we have */
    } finally {
      setLoadingMore(false);
    }
  }, [pingId, cursor, loadingMore]);

  const onSend = useCallback(async () => {
    const body = draft.trim();
    if (!body || !pingId || sending) return;
    setSending(true);
    setDraft('');
    const optimistic = {
      messageId: `tmp-${Date.now()}`,
      body,
      sentByMe: true,
      sentAt: new Date().toISOString(),
      read: false,
    };
    setMessages((cur) => [optimistic, ...cur]);
    try {
      const saved = await sendMessage(pingId, body);
      setMessages((cur) =>
        cur.map((m) =>
          m.messageId === optimistic.messageId
            ? { ...m, messageId: saved.messageId, sentAt: saved.sentAt }
            : m,
        ),
      );
      void reloadPings();
    } catch (e) {
      setMessages((cur) => cur.filter((m) => m.messageId !== optimistic.messageId));
      setDraft(body);
      setError(e instanceof ApiError ? e.message : 'Message didn’t send.');
    } finally {
      setSending(false);
    }
  }, [draft, pingId, sending, reloadPings]);

  // D-091: send a photo (library or camera), uploaded straight to storage.
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const sendPhoto = useCallback(
    async (source) => {
      if (!pingId || sendingPhoto) return;
      let image;
      try {
        const opts = {
          mediaType: 'photo',
          cropping: false,
          compressImageMaxWidth: 1440,
          compressImageMaxHeight: 1800,
          compressImageQuality: 0.85,
          forceJpg: true,
        };
        image =
          source === 'camera'
            ? await ImageCropPicker.openCamera(opts)
            : await ImageCropPicker.openPicker(opts);
      } catch (e) {
        if (e?.code !== 'E_PICKER_CANCELLED') {
          setError(
            source === 'camera'
              ? 'Couldn’t open the camera. Allow camera access in Settings.'
              : 'Couldn’t open your photos. Allow photo access in Settings.',
          );
        }
        return;
      }
      const optimistic = {
        messageId: `tmp-${Date.now()}`,
        body: '',
        image: { id: 'local', url: image.path, width: image.width, height: image.height },
        sending: true,
        sentByMe: true,
        sentAt: new Date().toISOString(),
        read: false,
      };
      setMessages((cur) => [optimistic, ...cur]);
      setSendingPhoto(true);
      try {
        const { assetId } = await uploadProfilePhoto(
          { uri: image.path, mimeType: image.mime || 'image/jpeg', fileSize: image.size },
          'CHAT_IMAGE',
        );
        const asset = await waitForProcessing(assetId, { kind: 'CHAT_IMAGE' });
        if (asset.status !== 'READY') throw new Error(asset.rejectionReason || 'Photo rejected');
        const saved = await sendChatMessage(pingId, { imageId: assetId });
        setMessages((cur) =>
          cur.map((m) =>
            m.messageId === optimistic.messageId
              ? {
                  ...m,
                  messageId: saved.messageId,
                  sentAt: saved.sentAt,
                  sending: false,
                  image: saved.image ?? m.image,
                }
              : m,
          ),
        );
        void reloadPings();
      } catch (e) {
        setMessages((cur) => cur.filter((m) => m.messageId !== optimistic.messageId));
        setError(e instanceof ApiError ? e.message : 'Photo didn’t send. Try again.');
      } finally {
        setSendingPhoto(false);
      }
    },
    [pingId, sendingPhoto, reloadPings],
  );

  const pickPhoto = useCallback(() => {
    Alert.alert('Send a photo', undefined, [
      { text: 'Take photo', onPress: () => void sendPhoto('camera') },
      { text: 'Choose from gallery', onPress: () => void sendPhoto('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [sendPhoto]);

  const onMessageLongPress = useCallback(
    (m) => {
      if (m.deleted || m.sending || String(m.messageId).startsWith('tmp-')) return;
      if (!m.sentByMe) {
        onReportMessage(m);
        return;
      }
      Alert.alert('Unsend message?', 'It will be removed for both of you.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unsend',
          style: 'destructive',
          onPress: async () => {
            const before = messages;
            setMessages((cur) =>
              cur.map((x) =>
                x.messageId === m.messageId ? { ...x, deleted: true, body: null, image: null } : x,
              ),
            );
            try {
              await unsendMessage(pingId, m.messageId);
              void reloadPings();
            } catch (e) {
              setMessages(before);
              setError(e instanceof ApiError ? e.message : 'Couldn’t unsend. Try again.');
            }
          },
        },
      ]);
    },
    // onReportMessage is stable for this screen's purposes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, pingId, reloadPings],
  );

  const [viewer, setViewer] = useState(null);

  const onAccept = useCallback(async () => {
    if (!pingId) return;
    setBusy(true);
    try {
      await acceptPingCtx(pingId);
      await loadFirst();
    } finally {
      setBusy(false);
    }
  }, [pingId, acceptPingCtx, loadFirst]);

  const onReject = useCallback(async () => {
    if (!pingId) return;
    setBusy(true);
    try {
      await rejectPingCtx(pingId);
      router.back();
    } finally {
      setBusy(false);
    }
  }, [pingId, rejectPingCtx, router]);

  // Report (Apple 1.2): the person from the ⋯ menu, a message by long-press.
  const [reportTarget, setReportTarget] = useState(null);
  const [blockedViaReport, setBlockedViaReport] = useState(false);

  const onMenu = useCallback(() => {
    if (!counterpart) return;
    Alert.alert(name, undefined, [
      {
        text: 'Report',
        onPress: () =>
          setReportTarget({ type: 'USER', id: counterpart.publicShortId, label: name }),
      },
      { text: 'Block', style: 'destructive', onPress: () => onBlock() },
      { text: 'Cancel', style: 'cancel' },
    ]);
    // onBlock is declared below; it is only called after a tap, by which time it exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counterpart, name]);

  const onReportMessage = useCallback((message) => {
    if (message.sentByMe) return;
    setReportTarget({ type: 'MESSAGE', id: message.messageId, label: 'this message' });
  }, []);

  const closeReport = useCallback(async () => {
    setReportTarget(null);
    if (blockedViaReport) {
      setBlockedViaReport(false);
      await reloadPings();
      router.back();
    }
  }, [blockedViaReport, reloadPings, router]);

  const onBlock = useCallback(() => {
    if (!counterpart) return;
    Alert.alert(
      `Block ${name}?`,
      'They won’t be able to see you or message you, and this chat disappears for both of you.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockUser(counterpart.publicShortId);
              await reloadPings();
              router.back();
              Alert.alert(
                `${name} is blocked`,
                'You can unblock them anytime in Myspace → Blocked people.',
                [
                  {
                    text: 'Undo',
                    onPress: () => {
                      unblockUser(counterpart.publicShortId)
                        .then(() => reloadPings())
                        .catch(() => {});
                    },
                  },
                  { text: 'OK' },
                ],
              );
            } catch (e) {
              setError(e instanceof ApiError ? e.message : 'Couldn’t block.');
            }
          },
        },
      ],
    );
  }, [counterpart, name, reloadPings, router]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <BackButton />
        <Pressable
          style={styles.headerCenter}
          disabled={!counterpart?.publicShortId}
          accessibilityRole="button"
          accessibilityLabel={`Open ${name}'s profile`}
          onPress={() =>
            router.push(`/grid/${encodeURIComponent(counterpart.publicShortId)}`)
          }
        >
          <Avatar uri={counterpart?.avatar} name={counterpart?.displayName} size={32} />
          <AppText variant="bodyStrong" numberOfLines={1}>
            {name}
          </AppText>
        </Pressable>
        {counterpart ? (
          <Pressable
            onPress={onMenu}
            hitSlop={10}
            style={styles.headerAction}
            accessibilityLabel="Report or block"
          >
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
          </Pressable>
        ) : (
          <View style={styles.headerAction} />
        )}
      </View>

      {error ? (
        <AppText variant="footnote" color="danger" style={styles.errline}>
          {error}
        </AppText>
      ) : null}

      {mode === 'unavailable' ? (
        <View style={styles.center}>
          <Ionicons name="chatbubble-outline" size={28} color={colors.textFaint} />
          <AppText variant="callout" color="textMuted" align="center" style={styles.hint}>
            {error ?? 'This conversation isn’t available.'}
          </AppText>
        </View>
      ) : mode === 'request' ? (
        <View style={styles.requestPane}>
          <Avatar
            uri={counterpart?.avatar}
            name={counterpart?.displayName}
            size={72}
            onPress={
              counterpart?.publicShortId
                ? () =>
                    router.push(
                      `/grid/${encodeURIComponent(counterpart.publicShortId)}`
                    )
                : undefined
            }
          />
          <AppText variant="title" align="center">
            {name}
          </AppText>
          <AppText variant="footnote" color="textFaint">
            wants to connect
            {request ? ` · ${relativeTime(request.createdAt)}` : ''}
          </AppText>
          {request?.openingMessage ? (
            <View
              style={[
                styles.openingBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText variant="body" color="textMuted">
                “{request.openingMessage}”
              </AppText>
            </View>
          ) : null}
          <AppText variant="footnote" color="textFaint" align="center" style={styles.hint}>
            Accepting opens messaging and lets them see your photos.
          </AppText>
          <View style={styles.requestButtons}>
            <View style={styles.actionHalf}>
              <Button label="Decline" variant="secondary" onPress={onReject} loading={busy} />
            </View>
            <View style={styles.actionHalf}>
              <Button label="Accept" onPress={onAccept} loading={busy} />
            </View>
          </View>
        </View>
      ) : mode === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} />
        </View>
      ) : (
        <KeyboardAware style={styles.flex}>
          <View style={styles.flex}>
            <FlatList
              style={styles.flex}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              data={messages}
              keyExtractor={(m) => m.messageId}
              inverted
              contentContainerStyle={styles.messages}
              showsVerticalScrollIndicator={false}
              onEndReached={loadMore}
              onEndReachedThreshold={0.3}
              ListFooterComponent={
                loadingMore ? (
                  <ActivityIndicator color={colors.textFaint} style={styles.morePad} />
                ) : null
              }
              renderItem={({ item, index }) => (
                <Bubble
                  message={item}
                  onLongPress={() => onMessageLongPress(item)}
                  onOpenImage={setViewer}
                  showReceipt={item.sentByMe && index === messages.findIndex((m) => m.sentByMe)}
                />
              )}
            />
            {messages.length === 0 ? (
              // Outside the inverted list, so it isn't drawn mirrored (D-103).
              <View pointerEvents="none" style={styles.emptyOverlay}>
                <AppText variant="footnote" color="textMuted" align="center">
                  You’re connected. Say hi.
                </AppText>
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.composer,
              { backgroundColor: colors.bgElevated, borderTopColor: colors.border },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send a photo"
              onPress={pickPhoto}
              disabled={sendingPhoto}
              style={[styles.photoBtn, { backgroundColor: colors.brandSoft }]}
            >
              {sendingPhoto ? (
                <ActivityIndicator color={colors.brand} />
              ) : (
                <Ionicons name="image-outline" size={21} color={colors.brand} />
              )}
            </Pressable>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              accessibilityLabel="Message"
              placeholder="Message"
              placeholderTextColor={colors.textFaint}
              multiline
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              onPress={onSend}
              disabled={!draft.trim() || sending}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: draft.trim() ? colors.brand : colors.surface,
                },
              ]}
            >
              <Ionicons
                name="arrow-up"
                size={20}
                color={draft.trim() ? colors.textOnBrand : colors.textFaint}
              />
            </Pressable>
          </View>
        </KeyboardAware>
      )}
      <Modal
        visible={!!viewer}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewer(null)}
      >
        <Pressable style={styles.viewer} onPress={() => setViewer(null)}>
          {viewer ? (
            <Image source={{ uri: viewer.url }} style={styles.viewerImg} contentFit="contain" />
          ) : null}
          <View style={styles.viewerClose}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </View>
        </Pressable>
      </Modal>
      <ReportSheet
        visible={!!reportTarget}
        target={reportTarget}
        blockShortId={counterpart?.publicShortId}
        onClose={() => void closeReport()}
        onDone={({ blocked }) => setBlockedViaReport(blocked)}
      />
    </SafeAreaView>
  );
}

function Bubble({ message, showReceipt, onLongPress, onOpenImage }) {
  const { colors } = useTheme();
  const mine = message.sentByMe;
  if (message.deleted) {
    return (
      <View style={[styles.bubbleRow, mine ? styles.bubbleRight : styles.bubbleLeft]}>
        <View style={[styles.bubble, styles.deletedBubble, { borderColor: colors.border }]}>
          <Ionicons name="ban-outline" size={14} color={colors.textFaint} />
          <AppText variant="footnote" color="textFaint" style={styles.italic}>
            {mine ? 'You unsent a message' : 'Message deleted'}
          </AppText>
        </View>
      </View>
    );
  }
  const img = message.image;
  const ratio =
    img?.width && img?.height ? Math.min(1.6, Math.max(0.6, img.width / img.height)) : 0.8;
  return (
    <View style={[styles.bubbleRow, mine ? styles.bubbleRight : styles.bubbleLeft]}>
      <Pressable
        onLongPress={onLongPress}
        onPress={img && !message.sending ? () => onOpenImage(img) : undefined}
        delayLongPress={350}
        accessibilityHint={mine ? 'Long-press to unsend' : 'Long-press to report'}
      >
        {img ? (
          <View style={[styles.photoWrap, { borderColor: mine ? colors.brand : colors.border }]}>
            <Image
              source={{ uri: img.url }}
              style={[styles.photo, { aspectRatio: ratio, backgroundColor: colors.surfaceHover }]}
              contentFit="cover"
              transition={150}
            />
            {message.sending ? (
              <View style={styles.photoSending}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
          </View>
        ) : null}
        {message.body ? (
          <View
            style={[
              styles.bubble,
              {
                backgroundColor: mine ? colors.brand : colors.surface,
                borderColor: mine ? colors.brand : colors.border,
                borderBottomRightRadius: mine ? 4 : radius.lg,
                borderBottomLeftRadius: mine ? radius.lg : 4,
              },
            ]}
          >
            <AppText style={[typeScale.body, { color: mine ? colors.textOnBrand : colors.text }]}>
              {message.body}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      <AppText variant="caption" color="textFaint" style={styles.stamp}>
        {relativeTime(message.sentAt)}
        {showReceipt ? (message.read ? ' · Read' : ' · Sent') : ''}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[5],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing[3],
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  headerAction: { width: 32, alignItems: 'flex-end' },
  errline: { paddingHorizontal: spacing[6], paddingTop: spacing[3] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  requestPane: {
    flex: 1,
    alignItems: 'center',
    padding: spacing[7],
    gap: spacing[4],
  },
  openingBox: {
    marginTop: spacing[3],
    padding: spacing[5],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignSelf: 'stretch',
  },
  hint: { marginTop: spacing[4], maxWidth: 300 },
  requestButtons: {
    flexDirection: 'row',
    gap: spacing[3],
    alignSelf: 'stretch',
    marginTop: spacing[5],
  },
  actionHalf: { flex: 1 },
  messages: { paddingHorizontal: spacing[5], paddingVertical: spacing[5], gap: spacing[3] },
  morePad: { paddingVertical: spacing[5] },
  emptyThread: { paddingVertical: spacing[9], transform: [{ scaleY: -1 }] },
  bubbleRow: { maxWidth: '82%', gap: 3 },
  bubbleLeft: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubbleRight: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  stamp: { paddingHorizontal: spacing[2] },
  deletedBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
  },
  italic: { fontStyle: 'italic' },
  photoWrap: {
    width: 230,
    borderRadius: radius.lg,
    borderWidth: 2,
    overflow: 'hidden',
    marginBottom: 4,
  },
  photo: { width: '100%' },
  photoSending: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center' },
  viewerImg: { width: '100%', height: '100%' },
  viewerClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[3],
    paddingHorizontal: spacing[5],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    minWidth: 0,
    textAlignVertical: 'top',
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
