import { applySpotlightStyles, mountSpotlight } from "./spotlight-ui.js";

applySpotlightStyles(document.head);

const ui = mountSpotlight(document.body, {
  overlay: false,
  onClose: () => window.close(),
});

ui.open();
