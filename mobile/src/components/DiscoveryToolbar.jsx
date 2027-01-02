import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import LinearGradient from "react-native-linear-gradient";
import { AppText } from "./AppText";
import { KinnredMark } from "./KinnredMark";
import { gradients } from "@/theme/tokens";
import { useTheme } from "@/theme/theme";

export function DiscoveryToolbar({
  onLikes,
  onSearch,
  onFilters,
  onPlans,
  plansActive = false,
  likesCount = 0,
  filterCount = 0,
}) {
  const { colors, scheme, toggleScheme } = useTheme();
  function control(
    icon,
    label,
    onPress,
    count = 0,
    accent = false,
    active = false
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.control,
          {
            backgroundColor: active
              ? colors.brand
              : pressed
              ? colors.surfaceHover
              : colors.bgElevated,
            borderColor: active ? colors.brand : colors.border,
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={20}
          color={active ? "#FFFFFF" : accent ? colors.brand : colors.text}
        />
        {count > 0 && (
          <View
            style={[
              styles.badge,
              { backgroundColor: colors.brand, borderColor: colors.bg },
            ]}
          >
            <AppText style={styles.badgeText}>
              {count > 9 ? "9+" : count}
            </AppText>
          </View>
        )}
      </Pressable>
    );
  }
  return (
    <View style={styles.row}>
      <AppText variant="title" style={styles.wordmark}>
        kinnred
        <AppText variant="title" style={{ color: colors.brand }}>
          .
        </AppText>
      </AppText>
      <View style={styles.controls}>
        {control(
          scheme === "light" ? "moon-outline" : "sunny-outline",
          "Switch to " + (scheme === "light" ? "dark" : "light") + " theme",
          toggleScheme
        )}
        {/* D-091: the logo opens "who liked you", with a count of new likes. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            likesCount > 0
              ? `${likesCount} new likes. See who liked you`
              : "See who liked you"
          }
          onPress={onLikes}
          style={({ pressed }) => [
            styles.logoBtn,
            { transform: [{ scale: pressed ? 0.94 : 1 }] },
          ]}
        >
          <LinearGradient
            colors={gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoFill}
          >
            <KinnredMark size={20} color="#FFFFFF" weight={1.8} />
          </LinearGradient>
          {likesCount > 0 && (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.heart, borderColor: colors.bg },
              ]}
            >
              <AppText style={styles.badgeText}>
                {likesCount > 99 ? "99+" : likesCount}
              </AppText>
            </View>
          )}
        </Pressable>
        {control("search-outline", "Search people", onSearch)}
        {control("options-outline", "Filter people", onFilters, filterCount)}
        {/* D-096: Plans sits beside Filter instead of among the quick filters. */}
        {onPlans
          ? control(
              plansActive ? "calendar" : "calendar-outline",
              plansActive ? "Back to people" : "Plans",
              onPlans,
              0,
              false,
              plansActive
            )
          : null}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  wordmark: {
    letterSpacing: -0.6,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  control: {
    width: 39,
    height: 39,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logoBtn: { width: 39, height: 39 },
  logoFill: {
    width: 39,
    height: 39,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 9, lineHeight: 12, color: "#FFFFFF" },
});
