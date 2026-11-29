// The trusted UID is set only from the Firebase console, never by a PIN session.
export function trustedGoogleAdmin(user, claims, access) {
  return Boolean(user && !user.isAnonymous && typeof access?.uid === 'string'
    && access.uid.length > 0 && user.uid === access.uid
    && claims?.email_verified === true
    && claims?.firebase?.sign_in_provider === 'google.com');
}
