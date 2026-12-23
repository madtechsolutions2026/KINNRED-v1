import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';

/**
 * Keeps its content above the on-screen keyboard. Drop-in for the old
 * `<KeyboardAvoidingView behavior="padding">`.
 *
 * Why not KeyboardAvoidingView: the app targets Android 16, which forces
 * edge-to-edge. Android then stops resizing the window for the keyboard
 * (adjustResize is ignored), and inside a Modal KeyboardAvoidingView often
 * reads the wrong height — the keyboard covered the ping message box.
 *
 * This measures the real overlap instead: where this view's bottom edge is,
 * versus where the keyboard's top edge is, and pads by exactly the difference.
 * On phones where Android does resize the window there is no overlap, so it
 * adds nothing; on edge-to-edge phones it adds what is missing. Same on iOS.
 */
export function KeyboardAware({ style, children, extraOffset = 0 }) {
  const ref = useRef(null);
  const [padding, setPadding] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const show = Keyboard.addListener(showEvent, (e) => {
      const keyboardTop = e.endCoordinates.screenY;
      // The outer box keeps its size when padding changes (it is flex / full
      // screen), so its bottom edge is stable to measure against.
      ref.current?.measureInWindow((_x, y, _w, height) => {
        const overlap = y + height - keyboardTop;
        setPadding(overlap > 0 ? overlap + extraOffset : 0);
      });
    });
    const hide = Keyboard.addListener(hideEvent, () => setPadding(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [extraOffset]);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[style, padding ? { paddingBottom: padding } : null]}
    >
      {children}
    </View>
  );
}
