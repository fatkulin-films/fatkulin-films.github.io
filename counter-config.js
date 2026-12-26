/* Owner-only adapter configuration. This file must be included before analytics.js.
 * Defaults are deliberately inert: no script injection, storage, or network request.
 * Before production, configure a real counter in the owner's account and obtain
 * consent through the site's approved consent UI before calling setConsent(true).
 */
window.FF_COUNTER_CONFIG = {
  enabled: false,
  counterId: "",
  allowedOrigins: [],
  goalName: "ff_event",
  metrikaOptions: {
    defer: true,
    sendTitle: false,
    clickmap: false,
    trackLinks: false,
    accurateTrackBounce: false,
    webvisor: false,
    trackHash: false
  }
};
