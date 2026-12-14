import { Linking } from 'react-native';

/** Public legal pages (kinnred-landing). Required by both stores. */
export const LEGAL_URLS = {
  terms: 'https://kinnred.com/terms.html',
  privacy: 'https://kinnred.com/privacy.html',
  guidelines: 'https://kinnred.com/guidelines.html',
  deleteAccount: 'https://kinnred.com/delete-account.html',
};

export const SUPPORT_EMAIL = 'madtechsolutions.in@gmail.com';

export function openUrl(url) {
  Linking.openURL(url).catch(() => {});
}
