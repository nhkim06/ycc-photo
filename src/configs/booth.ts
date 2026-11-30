/** Kiosk timing and output settings. Keep retentionHours in sync with the server's 24-hour policy. */
export const BOOTH_CONFIG = Object.freeze({
  captureCount: 6,
  countdownSeconds: 10,
  resetAfterSeconds: 120,
  retentionHours: 24,
  outputWidth: 1200,
  outputHeight: 1800,
})
