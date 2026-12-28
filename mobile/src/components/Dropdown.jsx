import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { AppText } from "./AppText";
import { useTheme } from "@/theme/theme";

/**
 * A select box (D-096): shows the chosen option; tapping opens a sheet with
 * the full list to pick from. `options` is [{ value, label }].
 */
export function Dropdown({
  value,
  options,
  onChange,
  placeholder = "Choose…",
  label,
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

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
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <SafeAreaView edges={["bottom"]} style={styles.sheetWrap}>
            <Pressable
              onPress={() => {}}
              style={[
                styles.sheet,
                { backgroundColor: colors.bg, borderColor: colors.border },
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
              <FlatList
                data={options}
                keyExtractor={(o) => o.value}
                initialScrollIndex={Math.max(
                  0,
                  options.findIndex((o) => o.value === value)
                )}
                getItemLayout={(_, i) => ({
                  length: 52,
                  offset: 52 * i,
                  index: i,
                })}
                renderItem={({ item }) => {
                  const on = item.value === value;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        onChange(item.value);
                        setOpen(false);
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
                }}
              />
            </Pressable>
          </SafeAreaView>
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
