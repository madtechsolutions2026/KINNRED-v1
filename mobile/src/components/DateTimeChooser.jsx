import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "./AppText";
import { useTheme } from "@/theme/theme";

const DAYS_AHEAD = 60;
const MINUTES = [0, 15, 30, 45];

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayLabel(d, i) {
  if (i === 0) return "Today";
  if (i === 1) return "Tomorrow";
  return d.toLocaleDateString(undefined, { weekday: "short" });
}

function hourLabel(h) {
  const am = h < 12;
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${am ? "AM" : "PM"}`;
}

/**
 * Tap-to-pick date and time for plans (D-096), no typing. Dates are the next
 * 60 days as chips; time is an hour row plus quarter-hour chips. Times already
 * past today are disabled. `value` is a Date or null; `onChange(Date)`.
 */
export function DateTimeChooser({ value, onChange }) {
  const { colors } = useTheme();
  const today = startOfDay(new Date());
  const days = useMemo(
    () =>
      Array.from({ length: DAYS_AHEAD }, (_, i) => {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        return d;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.getTime()]
  );

  const day = value ? startOfDay(value) : null;
  const hour = value ? value.getHours() : null;
  const minute = value ? value.getMinutes() : null;
  const now = new Date();

  function build(d, h, m) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  }

  function firstFreeSlot(d) {
    for (let h = 0; h < 24; h += 1) {
      for (const m of MINUTES) {
        const t = build(d, h, m);
        if (t.getTime() > now.getTime() + 5 * 60 * 1000) return t;
      }
    }
    return null;
  }

  function pickDay(d) {
    const h = hour ?? 18;
    const m = minute ?? 0;
    const t = build(d, h, m);
    onChange(t.getTime() > now.getTime() ? t : firstFreeSlot(d));
  }

  function pickHour(h) {
    const d = day ?? today;
    const m = minute ?? 0;
    let t = build(d, h, m);
    if (t.getTime() <= now.getTime()) {
      const later = MINUTES.map((x) => build(d, h, x)).find(
        (x) => x.getTime() > now.getTime()
      );
      if (!later) return;
      t = later;
    }
    onChange(t);
  }

  function pickMinute(m) {
    if (hour === null) return;
    const t = build(day ?? today, hour, m);
    if (t.getTime() <= now.getTime()) return;
    onChange(t);
  }

  const chip = (active, disabled) => [
    styles.chip,
    {
      backgroundColor: active ? colors.brand : colors.bgElevated,
      borderColor: active ? colors.brand : colors.border,
      opacity: disabled ? 0.35 : 1,
    },
  ];

  const sameDay = (a, b) => !!(a && b && a.getTime() === b.getTime());
  const isToday = !day || sameDay(day, today);

  return (
    <View style={styles.wrap}>
      <AppText variant="subhead" style={styles.label}>
        Date
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {days.map((d, i) => {
          const active = sameDay(day, d);
          return (
            <Pressable
              key={d.getTime()}
              onPress={() => pickDay(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: !!active }}
              accessibilityLabel={d.toDateString()}
              style={[...chip(active, false), styles.dayChip]}
            >
              <AppText
                variant="caption"
                style={{ color: active ? "#FFFFFF" : colors.textMuted }}
              >
                {dayLabel(d, i)}
              </AppText>
              <AppText
                variant="headline"
                style={{ color: active ? "#FFFFFF" : colors.text }}
              >
                {d.getDate()}
              </AppText>
              <AppText
                variant="caption"
                style={{ color: active ? "#FFFFFF" : colors.textFaint }}
              >
                {d.toLocaleDateString(undefined, { month: "short" })}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <AppText variant="subhead" style={styles.label}>
        Time
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {Array.from({ length: 24 }, (_, h) => {
          const past =
            isToday && build(today, h, 45).getTime() <= now.getTime();
          const active = hour === h;
          return (
            <Pressable
              key={h}
              disabled={past}
              onPress={() => pickHour(h)}
              accessibilityRole="button"
              accessibilityState={{ selected: !!active, disabled: !!past }}
              style={chip(active, past)}
            >
              <AppText
                variant="subhead"
                style={{ color: active ? "#FFFFFF" : colors.text }}
              >
                {hourLabel(h)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={[styles.row, styles.minutes]}>
        {MINUTES.map((m) => {
          const past =
            hour === null ||
            build(day ?? today, hour, m).getTime() <= now.getTime();
          const active = minute === m && hour !== null;
          return (
            <Pressable
              key={m}
              disabled={past}
              onPress={() => pickMinute(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: !!active, disabled: !!past }}
              style={[...chip(active, past), styles.minuteChip]}
            >
              <AppText
                variant="subhead"
                style={{ color: active ? "#FFFFFF" : colors.text }}
              >
                :{String(m).padStart(2, "0")}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {value ? (
        <AppText variant="footnote" color="brand" style={styles.summary}>
          {value.toLocaleString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "numeric",
            minute: "2-digit",
          })}
        </AppText>
      ) : (
        <AppText variant="footnote" color="textMuted" style={styles.summary}>
          Pick a date, then a time.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  label: { fontWeight: "600" },
  row: { flexDirection: "row", gap: 8, paddingRight: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dayChip: { width: 76, paddingVertical: 8, paddingHorizontal: 4 },
  minutes: { flexWrap: "wrap" },
  minuteChip: { flex: 1, minWidth: 60 },
  summary: { marginTop: 2 },
});
