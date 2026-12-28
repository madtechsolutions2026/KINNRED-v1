import { StyleSheet, View } from 'react-native';

/**
 * The Kinnred mark: three concentric rings ("people nearby, rippling out").
 * Drawn with views so it scales crisply at any size and takes any colour.
 */
export function KinnredMark({ size = 24, color = '#FFFFFF', weight, filled = true }) {
  const w = weight ?? Math.max(1.5, size * 0.07);
  const ring = (d) => ({
    position: 'absolute',
    width: d,
    height: d,
    borderRadius: d / 2,
    borderWidth: w,
    borderColor: color,
  });
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <View style={ring(size)} />
      <View style={ring(size * 0.66)} />
      <View style={[ring(size * 0.3), filled ? { backgroundColor: color } : null]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
