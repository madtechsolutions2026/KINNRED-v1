import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { AppText } from "./AppText";
import { useTheme } from "@/theme/theme";

/**
 * A select box (D-096): shows the chosen option; tapping opens a sheet with
 * the full list to pick from. `options` is [{ value, label }].
 *
 * Kept deliberately plain for Android (D-098): no safe-area view inside the
 * Modal (a Modal is a separate native window with no SafeAreaProvider above
 * it) and a ScrollView rather than a FlatList with initialScrollIndex, since
 * the list is ~23 rows and the scroll-to-index needs a layout pass the sheet
 * hasn't had yet when it opens.
 */
export function Dropdown({
  value,
  options,
  onChange,
  placeholder = "Choose…",
  label,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const list = Array.isArray(options) ? options : [];
  const current = list.find((o) => o.value === value);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? "Choose"}: ${
          current?.label ?? placeholder
        }`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.box,
          {
            borderColor: open ? colors.brand : colors.border,
            backgroundColor: pressed ? colors.surfaceHover : colors.surface,
          },
        ]}
      >
        <AppText
          variant="body"
          style={{ color: current ? colors.text : colors.textFaint, flex: 1 }}
        >
          {current?.label ?? placeholder}
        </AppText>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheetWrap}>
            <Pressable
              onPress={() => {}}
              style={[
                styles.sheet,
                {
                  backgroundColor: colors.bg,
                  borderColor: colors.border,
                  paddingBottom: 12 + (insets?.bottom ?? 0),
                },
              ]}
            >
              <View style={styles.sheetHead}>
                <AppText variant="headline">{label ?? "Choose"}</AppText>
                <Pressable
                  onPress={() => setOpen(false)}
                  hitSlop={10}
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={22} color={colors.text} />
                </Pressable>
              </View>
              <ScrollView
                style={styles.list}
                keyboardShouldPersistTaps="handled"
              >
                {list.map((item) => {
                  const on = item.value === value;
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !!on }}
                      onPress={() => {
                        setOpen(false);
                        onChange?.(item.value);
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        {
                          backgroundColor: on
                            ? colors.brandSoft
                            : pressed
                            ? colors.surfaceHover
                            : "transparent",
                        },
                      ]}
                    >
                      <AppText
                        variant="body"
                        style={{
                          flex: 1,
                          color: on ? colors.brand : colors.text,
                        }}
                      >
                        {item.label}
                      </AppText>
                      {on ? (
                        <Ionicons
                          name="checkmark"
                          size={20}
                          color={colors.brand}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheetWrap: { maxHeight: "75%" },
  list: { flexGrow: 0 },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 12,
    overflow: "hidden",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  option: {
    height: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
});
