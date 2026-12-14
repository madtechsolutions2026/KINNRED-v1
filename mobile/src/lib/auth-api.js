import { Platform } from 'react-native';
import { apiFetch } from './api';
export const DEVICE_LABEL = `Kinnred · ${
  Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'
}`;

export function requestOtp(phone) {
  return apiFetch('/auth/otp/request', {
    method: 'POST',
    body: { phone },
  });
}

export function verifyOtp(phone, code) {
  return apiFetch('/auth/otp/verify', {
    method: 'POST',
    body: { phone, code, deviceLabel: DEVICE_LABEL },
  });
}

export function register(input) {
  return apiFetch('/auth/register', {
    method: 'POST',
    body: { ...input, deviceLabel: DEVICE_LABEL },
  });
}

export function toStoredSession(session, userId) {
  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    userId,
  };
}
