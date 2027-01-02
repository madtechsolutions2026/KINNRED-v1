import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "@/lib/router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Img as Image } from "@/components/Img";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { KinnredMark } from "@/components/KinnredMark";
import { PhotoCarousel } from "@/components/PhotoCarousel";
import { AppText } from "@/components/AppText";
import { Button } from "@/components/Button";
import { BackButton } from "@/components/BackButton";
import { Chip } from "@/components/Chip";
import { PingComposeSheet } from "@/components/PingComposeSheet";
import { ReportSheet } from "@/components/ReportSheet";
import {
  getPublicProfile,
  likeProfile,
  LOOKING_FOR_LABELS,
} from "@/lib/users-api";
import { usePings } from "@/lib/pings";
import { useProfile } from "@/lib/profile";
import LinearGradient from "react-native-linear-gradient";
import { onRealtime } from "@/lib/realtime";
import { ApiError } from "@/lib/api";
import { gradients, radius, spacing } from "@/theme/tokens";
import { useTheme } from "@/theme/theme";

export default function PublicProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  // Opened from the Grid as /grid/:shortId, or from a circle as
  // /circles/:circleId/people/:personId (where shortId is the circle's).
  const params = useLocalSearchParams();
  const shortId = params.personId ?? params.shortId;
  const { reload: reloadPings } = usePings();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockedViaReport, setBlockedViaReport] = useState(false);
  const [pingState, setPingState] = useState("idle");
  const { profile: me } = useProfile();
  // Your own card opens this screen too (client spec: "as other people see
  // it"). Built from your own profile, following your lock setting, so it
  // needs no extra endpoint and records no profile view.
  const isSelf = !!me && shortId === me.publicShortId;

  // D-091: like / unlike, optimistic with rollback.
  async function toggleLike() {
    if (!profile) return;
    const next = !profile.likedByMe;
    setProfile((p) => (p ? { ...p, likedByMe: next } : p));
    try {
      await likeProfile(profile.publicShortId, next);
    } catch {
      setProfile((p) => (p ? { ...p, likedByMe: !next } : p));
    }
  }

  // What fills the hero (D-085, client spec):
  //   photos unlocked → photos, with aesthetics in a row below
  //   photos locked or none → aesthetics in place of the photos
  //   neither → the Kinnred placeholder
  // A locked photo's blurred copy is never shown: aesthetics replace the blur.
  const photosLocked = !!profile?.photosBlurred;
  const showPhotos = !!profile && !photosLocked && profile.photos.length > 0;
  const aesthetics = profile?.aesthetics ?? [];
  // D-096: photos and aesthetics together in one auto-playing carousel.
  const gallery = useMemo(
    () => (showPhotos ? [...profile.photos, ...aesthetics] : aesthetics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.photos, profile?.aesthetics, showPhotos]
  );
  const { width } = useWindowDimensions();
  const heroSize = Math.round(Math.min(width, 520));

  useEffect(() => {
    if (!shortId || !me) return;
    if (shortId === me.publicShortId) {
      setProfile({
        ...me,
        photos: me.photos ?? [],
        aesthetics: me.aesthetics ?? [],
        photosBlurred: !!me.photosLocked,
      });
      return;
    }
    getPublicProfile(shortId)
      .then(setProfile)
      .catch((e) => {
        setError(
          e instanceof ApiError && e.status === 404
            ? "This profile isn’t available."
            : e instanceof ApiError
            ? e.message
            : "Couldn’t load this profile."
        );
      });
  }, [shortId, me]);

  // If they accept the ping while we're still looking at their profile.
  const pingedPingId = useRef(null);
  useEffect(() => {
    const off = onRealtime("ping:accepted", (e) => {
      if (e.by.publicShortId === shortId || e.pingId === pingedPingId.current) {
        setPingState("connected");
      }
    });
    return off;
  }, [shortId]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <SafeAreaView edges={["top"]} style={styles.headerFloat}>
        <BackButton />
      </SafeAreaView>

      {error ? (
        <View style={styles.center}>
          <Ionicons
            name="person-remove-outline"
            size={28}
            color={colors.textFaint}
          />
          <AppText variant="callout" color="textMuted" align="center">
            {error}
          </AppText>
        </View>
      ) : !profile ? (
        <View style={styles.center}>
          <AppText color="textMuted">Loading…</AppText>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: spacing[11] }}
        >
          {/* Photo hero */}
          <View
            style={[
              styles.hero,
              {
                width: heroSize,
                height: heroSize,
                backgroundColor: colors.surface,
              },
            ]}
          >
            {gallery.length ? (
              <PhotoCarousel items={gallery} size={heroSize} />
            ) : (
              <View style={StyleSheet.absoluteFill}>
                <LinearGradient
                  colors={gradients.vivid}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.center}>
                  <AppText variant="display" style={{ color: "#FFFFFF" }}>
                    {(profile.displayName ?? "K").slice(0, 1).toUpperCase()}
                  </AppText>
                </View>
              </View>
            )}

            {photosLocked ? (
              <View style={[styles.lockNote, { backgroundColor: colors.bg }]}>
                <Ionicons name="lock-closed" size={13} color={colors.text} />
                <AppText variant="caption" color="textMuted">
                  {gallery.length
                    ? "Photos locked · showing aesthetics"
                    : "Photos locked"}
                </AppText>
              </View>
            ) : null}
          </View>

          {isSelf ? (
            <View
              style={[styles.selfNote, { backgroundColor: colors.brandSoft }]}
            >
              <Ionicons name="eye-outline" size={15} color={colors.brand} />
              <AppText
                variant="footnote"
                color="brand"
                style={styles.selfNoteText}
              >
                This is how others see your profile
                {photosLocked ? " — your photos are locked." : "."}
              </AppText>
            </View>
          ) : null}

          <View style={styles.body}>
            <View style={styles.nameRow}>
              <AppText variant="title" numberOfLines={1} style={styles.name}>
                {profile.displayName ?? "Someone nearby"}
              </AppText>
              {profile.isVerified ? (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.success}
                />
              ) : null}
            </View>
            <AppText variant="subhead" color="textMuted">
              {profile.age} · {titleCase(profile.gender)}
            </AppText>

            {profile.username ? (
              <AppText variant="caption" color="textFaint">
                @{profile.username}
              </AppText>
            ) : null}
            {/* D-096: their upcoming plans, titles only. */}
            {profile.plans?.length ? (
              <View style={styles.plansRow}>
                <Ionicons
                  name="calendar-outline"
                  size={13}
                  color={colors.brand}
                />
                <AppText
                  variant="caption"
                  color="textMuted"
                  numberOfLines={1}
                  style={styles.flex1}
                >
                  {profile.plans.map((p) => p.title).join(" · ")}
                </AppText>
              </View>
            ) : null}
            {profile.bio ? (
              <Section title="About">
                <AppText variant="body" color="textMuted">
                  {profile.bio}
                </AppText>
              </Section>
            ) : null}

            {profile.interests.length > 0 ? (
              <Section title="Interests">
                <View style={styles.chips}>
                  {profile.interests.map((i) => (
                    <Chip key={i} label={i} />
                  ))}
                </View>
              </Section>
            ) : null}

            {profile.lookingFor.length > 0 ? (
              <Section title="Looking for">
                <View style={styles.chips}>
                  {profile.lookingFor.map((l) => (
                    <Chip key={l} label={LOOKING_FOR_LABELS[l]} tone="brand" />
                  ))}
                </View>
              </Section>
            ) : null}

            {isSelf ? (
              <View style={styles.cta}>
                <Button
                  label="Edit in Myspace"
                  onPress={() => router.push("/myspace")}
                />
              </View>
            ) : (
              <View style={styles.cta}>
                <View style={styles.ctaRow}>
                  <View style={styles.ctaMain}>
                    {pingState === "connected" ? (
                      <Button
                        label="Open chat"
                        onPress={() => router.replace("/pings")}
                      />
                    ) : pingState === "pending" ? (
                      <Button
                        label="Ping sent"
                        variant="secondary"
                        disabled
                        onPress={() => {}}
                      />
                    ) : (
                      <Button
                        label="Ping"
                        onPress={() => setComposeOpen(true)}
                      />
                    )}
                  </View>
                  {/* D-091: like their profile (right side for thumb reach). Never unlocks photos. */}
                  <Pressable
                    onPress={toggleLike}
                    accessibilityRole="button"
                    accessibilityLabel={
                      profile.likedByMe ? "Remove your like" : "Like profile"
                    }
                    style={({ pressed }) => [
                      styles.heartBtn,
                      {
                        backgroundColor: profile.likedByMe
                          ? colors.heart
                          : colors.brandSoft,
                        transform: [{ scale: pressed ? 0.92 : 1 }],
                      },
                    ]}
                  >
                    <KinnredMark
                      size={24}
                      color={profile.likedByMe ? "#FFFFFF" : colors.heart}
                      weight={2.2}
                      filled={profile.likedByMe}
                    />
                  </Pressable>
                </View>
                {pingState === "pending" ? (
                  <AppText variant="caption" color="textFaint" align="center">
                    Waiting for {profile.displayName ?? "them"} to accept.
                  </AppText>
                ) : null}
                <Button
                  label="Report or block"
                  variant="ghost"
                  haptic={false}
                  onPress={() => setReportOpen(true)}
                />
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {profile ? (
        <ReportSheet
          visible={reportOpen}
          target={{
            type: "USER",
            id: profile.publicShortId,
            label: profile.displayName ?? "this person",
          }}
          blockShortId={profile.publicShortId}
          onClose={() => {
            setReportOpen(false);
            if (blockedViaReport) {
              void reloadPings();
              router.back();
            }
          }}
          onDone={({ blocked }) => setBlockedViaReport(blocked)}
        />
      ) : null}

      {profile ? (
        <PingComposeSheet
          visible={composeOpen}
          toPublicShortId={profile.publicShortId}
          toName={profile.displayName ?? "them"}
          onClose={() => setComposeOpen(false)}
          onSent={({ pingId, state }) => {
            setComposeOpen(false);
            pingedPingId.current = pingId;
            void reloadPings();
            if (state === "ACCEPTED") {
              setPingState("connected");
              router.push(`/pings/${pingId}`);
            } else {
              setPingState("pending");
            }
          }}
        />
      ) : null}
    </View>
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <AppText variant="overline" color="textFaint">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function titleCase(s) {
  return s
    .toLowerCase()
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

const styles = StyleSheet.create({
  selfNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    marginHorizontal: spacing[6],
    marginTop: spacing[4],
    padding: spacing[3],
    borderRadius: radius.md,
  },
  selfNoteText: { flex: 1 },
  aesthetics: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  aesthetic: { width: "31%", aspectRatio: 1, borderRadius: radius.md },
  root: { flex: 1 },
  headerFloat: {
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: 10,
    paddingHorizontal: spacing[6],
    paddingTop: spacing[3],
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[4],
    padding: spacing[8],
  },
  hero: { overflow: "hidden", alignSelf: "center" },
  plansRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  flex1: { flexShrink: 1 },
  thumbs: {
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 2,
    overflow: "hidden",
  },
  body: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[6],
    gap: spacing[3],
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  name: { flexShrink: 1 },
  section: { marginTop: spacing[7], gap: spacing[4] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  lockNote: {
    position: "absolute",
    top: spacing[8],
    right: spacing[5],
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
  },
  cta: { marginTop: spacing[9], gap: spacing[3] },
  ctaRow: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  ctaMain: { flex: 1 },
  heartBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
});
