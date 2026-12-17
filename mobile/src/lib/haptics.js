/**
 * Haptic feedback. Same call shape the screens already use:
 *   Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
 *   Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
 * Every call returns a promise, so `.catch(() => {})` at call sites keeps working.
 */
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

const options = { enableVibrateFallback: false, ignoreAndroidSystemSettings: false };

export const ImpactFeedbackStyle = { Light: 'impactLight', Medium: 'impactMedium', Heavy: 'impactHeavy', Soft: 'soft', Rigid: 'rigid' };
export const NotificationFeedbackType = { Success: 'notificationSuccess', Warning: 'notificationWarning', Error: 'notificationError' };

function trigger(type) {
  try {
    ReactNativeHapticFeedback.trigger(type, options);
    return Promise.resolve();
  } catch (e) {
    return Promise.reject(e);
  }
}

export const impactAsync = (style = ImpactFeedbackStyle.Medium) => trigger(style);
export const notificationAsync = (type = NotificationFeedbackType.Success) => trigger(type);
export const selectionAsync = () => trigger('selection');
