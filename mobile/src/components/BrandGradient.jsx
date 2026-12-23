import LinearGradient from 'react-native-linear-gradient';
import { StyleSheet } from 'react-native';
import { gradients } from '@/theme/tokens';
export function BrandGradient() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={gradients.brand}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[StyleSheet.absoluteFill, { borderRadius: 999 }]}
    />
  );
}
