import { useEffect, useRef } from 'react';
import { Animated, Image as RNImage } from 'react-native';

const RESIZE = { cover: 'cover', contain: 'contain', fill: 'stretch', none: 'center', 'scale-down': 'contain' };

/**
 * Image with the props the screens use: `contentFit` ('cover' | 'contain' |
 * 'fill' ...) and `transition` (fade-in in ms once loaded). Everything else is
 * passed to React Native's Image.
 *
 * Uses `onLoadEnd` and a brief safety fallback so cached/recycled images on
 * Android never stay stuck invisible at opacity 0.
 */
export function Img({ contentFit = 'cover', transition = 0, style, source, onLoad, onLoadEnd, ...rest }) {
  const opacity = useRef(new Animated.Value(transition ? 0 : 1)).current;
  const uri = source && typeof source === 'object' ? source.uri : source;

  const reveal = () => {
    if (!transition) return;
    Animated.timing(opacity, { toValue: 1, duration: transition, useNativeDriver: true }).start();
  };

  useEffect(() => {
    if (!transition) {
      opacity.setValue(1);
      return;
    }
    const timer = setTimeout(() => opacity.setValue(1), Math.max(transition * 2, 350));
    return () => clearTimeout(timer);
  }, [uri, transition, opacity]);

  return (
    <Animated.Image
      {...rest}
      source={source}
      style={[style, transition ? { opacity } : null]}
      resizeMode={RESIZE[contentFit] ?? 'cover'}
      onLoad={(e) => {
        reveal();
        onLoad?.(e);
      }}
      onLoadEnd={(e) => {
        reveal();
        onLoadEnd?.(e);
      }}
    />
  );
}

/** Prefetch, for screens that warm the next photo. */
Img.prefetch = (uri) => RNImage.prefetch(uri);
