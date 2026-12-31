/**
 * Helpers for interacting with Home Assistant's native UI features
 * (confirmation dialogs, toast notifications) via DOM events.
 */

const DIALOG_STYLE = [
  "border: none",
  "border-radius: var(--ha-card-border-radius, 12px)",
  "padding: 24px",
  "max-width: 450px",
  "width: calc(100% - 48px)",
  "max-height: 90vh",
  "overflow-y: auto",
  "box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3)",
  "font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif)",
  "background: var(--card-background-color, var(--ha-card-background, #fff))",
  "color: var(--primary-text-color, #212121)",
].join("; ");

const BUTTON_STYLE = [
  "padding: 8px 16px",
  "border: none",
  "border-radius: 4px",
  "font-size: 14px",
  "font-family: inherit",
  "cursor: pointer",
].join("; ");

const INPUT_STYLE = [
  "width: 100%",
  "padding: 8px 12px",
  "border: 1px solid var(--divider-color, #e0e0e0)",
  "border-radius: 4px",
  "background: var(--card-background-color, #fff)",
  "color: var(--primary-text-color, #212121)",
  "font-size: 14px",
  "font-family: inherit",
  "box-sizing: border-box",
  "margin-bottom: 24px",
].join("; ");

/**
 * An element with fixed styles and a text. Texts hold names from devices and
 * files, so they are only ever set as `textContent`, never parsed as markup.
 */
function styledElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.style.cssText = style;
  element.textContent = text;
  return element;
}

interface ModalParams {
  title?: string;
  text?: string;
  confirmText?: string;
  dismissText?: string;
  destructive?: boolean;
}

/**
 * Open a modal with title, text, `content` and the two buttons. `finish` is
 * called once: with true for the confirm button, with false otherwise.
 */
function openModal(
  params: ModalParams,
  content: HTMLElement[],
  finish: (confirmed: boolean) => void,
): { close: (confirmed: boolean) => void } {
  const previousFocus = document.activeElement as HTMLElement | null;
  const dialog = styledElement("dialog", DIALOG_STYLE);

  if (params.title) {
    dialog.append(
      styledElement("h2", "margin: 0 0 16px; font-size: 18px; font-weight: 500;", params.title),
    );
  }
  if (params.text) {
    const margin = content.length > 0 ? "0 0 16px" : "0 0 24px";
    dialog.append(
      styledElement(
        "p",
        `margin: ${margin}; white-space: pre-line; line-height: 1.5; overflow-wrap: anywhere; ` +
          "color: var(--secondary-text-color, #727272);",
        params.text,
      ),
    );
  }
  dialog.append(...content);

  const close = (confirmed: boolean) => {
    dialog.close();
    dialog.remove();
    previousFocus?.focus();
    finish(confirmed);
  };

  const dismiss = styledElement(
    "button",
    `${BUTTON_STYLE}; background: transparent; color: var(--primary-text-color, #212121)`,
    params.dismissText || "Cancel",
  );
  dismiss.className = "dismiss";
  dismiss.addEventListener("click", () => close(false));

  const confirmColor = params.destructive
    ? "var(--error-color, #db4437)"
    : "var(--primary-color, #03a9f4)";
  const confirm = styledElement(
    "button",
    `${BUTTON_STYLE}; background: ${confirmColor}; color: #fff`,
    params.confirmText || "OK",
  );
  confirm.className = "confirm";
  confirm.addEventListener("click", () => close(true));

  const buttons = styledElement("div", "display: flex; justify-content: flex-end; gap: 8px;");
  buttons.append(dismiss, confirm);
  dialog.append(buttons);

  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close(false);
  });

  document.body.appendChild(dialog);
  dialog.showModal();
  return { close };
}

/**
 * Show a confirmation dialog.
 * Returns a promise that resolves to true if confirmed, false otherwise.
 */
export function showConfirmationDialog(
  _element: HTMLElement,
  params: ModalParams,
): Promise<boolean> {
  return new Promise((resolve) => {
    openModal(params, [], resolve);
  });
}

/**
 * Show a prompt dialog with a text input field.
 * Returns the entered value if confirmed, or null if dismissed.
 */
export function showPromptDialog(
  _element: HTMLElement,
  params: {
    title?: string;
    text?: string;
    inputLabel?: string;
    defaultValue?: string;
    confirmText?: string;
    dismissText?: string;
  },
): Promise<string | null> {
  return new Promise((resolve) => {
    const content: HTMLElement[] = [];
    if (params.inputLabel) {
      content.push(
        styledElement(
          "label",
          "display: block; margin-bottom: 4px; font-size: 12px; " +
            "color: var(--secondary-text-color, #727272);",
          params.inputLabel,
        ),
      );
    }
    const input = styledElement("input", INPUT_STYLE);
    input.type = "text";
    input.className = "prompt-input";
    input.value = params.defaultValue ?? "";
    content.push(input);

    const { close } = openModal(params, content, (confirmed) =>
      resolve(confirmed ? input.value : null),
    );
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") close(true);
    });
    input.focus();
    input.select();
  });
}

/**
 * Show a native HA toast notification.
 */
export function showToast(
  element: HTMLElement,
  params: {
    message: string;
    duration?: number;
  },
): void {
  const event = new CustomEvent("hass-notification", {
    bubbles: true,
    composed: true,
    detail: params,
  });
  element.dispatchEvent(event);
}
