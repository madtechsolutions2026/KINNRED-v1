import { useRef } from 'react';
import { Animated, Image as RNImage } from 'react-native';

const RESIZE = { cover: 'cover', contain: 'contain', fill: 'stretch', none: 'center', 'scale-down': 'contain' };

/**
 * Image with the props the screens use: `contentFit` ('cover' | 'contain' |
 * 'fill' ...) and `transition` (fade-in in ms once loaded). Everything else is
 * passed to React Native's Image.
 */
export function Img({ contentFit = 'cover', transition = 0, style, onLoad, ...rest }) {
  const opacity = useRef(new Animated.Value(transition ? 0 : 1)).current;
  return (
    <Animated.Image
      {...rest}
      style={[style, transition ? { opacity } : null]}
      resizeMode={RESIZE[contentFit] ?? 'cover'}
      onLoad={(e) => {
        if (transition) Animated.timing(opacity, { toValue: 1, duration: transition, useNativeDriver: true }).start();
        onLoad?.(e);
      }}
    />
  );
}

/** Prefetch, for screens that warm the next photo. */
Img.prefetch = (uri) => RNImage.prefetch(uri);
