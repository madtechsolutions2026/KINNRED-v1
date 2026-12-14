import { Text } from 'react-native';
import { typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

/**
 * The only text primitive in the app. Pick a `variant` from the type scale and
 * a semantic `color` role — never set fontSize/fontFamily/colour inline.
 */
export function AppText({ variant = 'body', color = 'text', align, style, ...rest }) {
  const { colors } = useTheme();
  return (
    <Text
      {...rest}
      style={[typeScale[variant], { color: colors[color], textAlign: align }, style]}
    />
  );
}
