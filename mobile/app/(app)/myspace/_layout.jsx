import { Stack } from 'expo-router';
import { useTheme } from '@/theme/theme';

export default function MyspaceLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="edit" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="photos" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="qr" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="viewers" />
      <Stack.Screen name="delete" />
    </Stack>
  );
}
