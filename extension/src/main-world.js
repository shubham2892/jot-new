/**
 * Runs in the page's own JavaScript context.
 *
 * Most "copy" buttons on documentation and code sites call
 * navigator.clipboard.writeText(), which never dispatches a copy event, so the
 * isolated-world listener cannot see them. Wrapping the clipboard API is the
 * only way to observe those copies — and it has to happen in the page's world,
 * because content scripts get their own separate `navigator`.
 *
 * The wrapper only reads; it always delegates to the original implementation.
 */
(() => {
  const send = (text, source) => {
    if (typeof text !== "string" || !text.trim()) return;
    try {
      window.postMessage(
        { __yellowPadClip: true, text, source },
        window.location.origin
      );
    } catch {
      // postMessage can throw on opaque origins; nothing to recover.
    }
  };

  try {
    const clipboard = navigator.clipboard;
    if (clipboard?.writeText) {
      const originalWriteText = clipboard.writeText.bind(clipboard);
      clipboard.writeText = function (text) {
        send(String(text), "clipboard-api");
        return originalWriteText(text);
      };
    }

    if (clipboard?.write) {
      const originalWrite = clipboard.write.bind(clipboard);
      clipboard.write = function (items) {
        Promise.resolve()
          .then(async () => {
            for (const item of items ?? []) {
              if (!item?.types?.includes?.("text/plain")) continue;
              const blob = await item.getType("text/plain");
              send(await blob.text(), "clipboard-api");
            }
          })
          .catch(() => {});
        return originalWrite(items);
      };
    }
  } catch {
    // A page may freeze navigator.clipboard; capture degrades to copy events.
  }

  /**
   * The classic copy-to-clipboard trick puts text in an offscreen textarea,
   * selects it, and calls execCommand. That selection lives on the element and
   * never reaches the document selection, so both have to be checked.
   */
  const readCopiedText = () => {
    const active = document.activeElement;
    if (
      (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) &&
      active.type?.toLowerCase() !== "password"
    ) {
      const { selectionStart, selectionEnd, value } = active;
      if (
        typeof selectionStart === "number" &&
        typeof selectionEnd === "number" &&
        selectionEnd > selectionStart
      ) {
        return value.slice(selectionStart, selectionEnd);
      }
    }
    return window.getSelection?.()?.toString() ?? "";
  };

  try {
    const originalExecCommand = document.execCommand?.bind(document);
    if (originalExecCommand) {
      document.execCommand = function (commandId, ...rest) {
        const result = originalExecCommand(commandId, ...rest);
        if (String(commandId).toLowerCase() === "copy") {
          send(readCopiedText(), "exec-command");
        }
        return result;
      };
    }
  } catch {
    // Same as above — non-fatal.
  }
})();
