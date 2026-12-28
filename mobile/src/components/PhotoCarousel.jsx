import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Img as Image } from "@/components/Img";

const AUTO_MS = 3500;

/**
 * Square, swipeable photo carousel for profiles (D-096). Moves on its own
 * every few seconds, pauses while the person is swiping, and has previous /
 * next buttons plus dots. `items` are { id, url }.
 */
export function PhotoCarousel({ items, size, children }) {
  const list = useRef(null);
  const [index, setIndex] = useState(0);
  const touching = useRef(false);
  const count = items.length;

  const go = useCallback(
    (i) => {
      if (!count) return;
      const next = (i + count) % count;
      list.current?.scrollToOffset({ offset: next * size, animated: true });
      setIndex(next);
    },
    [count, size]
  );

  // Reset when the photos change (another profile opened).
  useEffect(() => {
    setIndex(0);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [items]);

  useEffect(() => {
    if (count < 2) return undefined;
    const t = setInterval(() => {
      if (!touching.current) go(index + 1);
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [count, index, go]);

  return (
    <View style={{ width: size, height: size }}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(p) => p.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: size, offset: size * i, index: i })}
        onScrollBeginDrag={() => {
          touching.current = true;
        }}
        onMomentumScrollEnd={(e) => {
          touching.current = false;
          setIndex(Math.round(e.nativeEvent.contentOffset.x / size));
        }}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item.url }}
            style={{ width: size, height: size }}
            contentFit="cover"
          />
        )}
      />

      {count > 1 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous photo"
            onPress={() => go(index - 1)}
            hitSlop={8}
            style={[styles.arrow, styles.left]}
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next photo"
            onPress={() => go(index + 1)}
            hitSlop={8}
            style={[styles.arrow, styles.right]}
          >
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </Pressable>
          <View pointerEvents="none" style={styles.dots}>
            {items.map((p, i) => (
              <View
                key={p.id}
                style={[styles.dot, i === index ? styles.dotOn : null]}
              />
            ))}
          </View>
        </>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  arrow: {
    position: "absolute",
    top: "50%",
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  left: { left: 12 },
  right: { right: 12 },
  dots: {
    position: "absolute",
    bottom: 14,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  dotOn: { width: 20, backgroundColor: "#FFFFFF" },
});
