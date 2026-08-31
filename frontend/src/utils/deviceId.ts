const DEVICE_ID_KEY = 'transcriber_device_id';

/**
 * Returns a stable, anonymous identifier for this browser.
 * Created once and persisted in localStorage. This is how we scope
 * transcription history to "this person" without requiring login,
 * per the project's no-auth-for-MVP decision.
 */
export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}