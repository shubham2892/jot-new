/**
 * Classic-script entry for on-demand injection. The command grants activeTab,
 * then this file import()s the overlay module and toggles it.
 */
(async () => {
  try {
    const module = await import(chrome.runtime.getURL("src/spotlight.js"));
    module.toggle();
  } catch (error) {
    console.error("[Yellow Pad] spotlight inject failed", error);
  }
})();
