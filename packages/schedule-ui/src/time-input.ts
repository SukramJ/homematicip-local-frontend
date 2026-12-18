import { LitElement, css, html, PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { safeCustomElement } from "./safe-element";

/**
 * How `<hmip-time-input>` lets the user enter a time.
 *
 * - `native` — `<input type="time">`, the browser's own control and picker.
 * - `text` — a text field with `inputmode="numeric"` that requests the on-screen
 *   keyboard; the entry is parsed and normalised to `HH:MM`.
 * - `auto` — `text` where the native control is known not to work on touch,
 *   `native` everywhere else (see `detectTimeEntryMode`).
 */
export type TimeEntryMode = "auto" | "native" | "text";

/** The value an end-of-day field carries for midnight at the end of the day. */
const END_OF_DAY = "24:00";
/** What a native time control shows for `END_OF_DAY`; it cannot show 24:00. */
const NATIVE_END_OF_DAY = "23:59";

/**
 * Accepted typed forms: `7`, `07`, `730`, `0730`, `7:30`, `07:30`, `7.30`.
 * The digit-only forms matter: a numeric on-screen keyboard often has no colon.
 * Kept in step with the `pattern` attribute of the text field.
 */
const ENTRY_PATTERN = /^(\d{1,2})(?:[:.]?(\d{2}))?$/;
const ENTRY_PATTERN_ATTRIBUTE = "[0-9]{1,2}([:.]?[0-9]{2})?";

/**
 * Parse what a user typed into a time field. Returns the time as `HH:MM`, or
 * `null` when the text is not a time.
 *
 * With `endOfDay`, `24:00` is accepted, and `23:59` is read as `24:00` — the
 * same rule the climate editor has always applied to the end of a period,
 * because a native time control cannot show 24:00 and offers 23:59 instead.
 */
export function parseTimeEntry(text: string, endOfDay = false): string | null {
  const match = ENTRY_PATTERN.exec(text.trim());
  if (!match) return null;
  const hour = parseInt(match[1], 10);
  const minute = match[2] === undefined ? 0 : parseInt(match[2], 10);
  if (endOfDay && hour === 24 && minute === 0) return END_OF_DAY;
  if (hour > 23 || minute > 59) return null;
  const value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return endOfDay && value === NATIVE_END_OF_DAY ? END_OF_DAY : value;
}

/**
 * Pick the entry mode for this browser.
 *
 * Firefox on the desktop renders `<input type="time">` as segmented hour and
 * minute fields. Up to Firefox 153 (the current ESR) it has no picker for
 * them, and tapping a segment does not raise a touch keyboard (issue #142).
 * Firefox 154 turned a picker panel on, but whether a tap on a touchscreen
 * opens it is not documented. Whether a touchscreen is present is not reliably
 * visible to the page either, so every desktop Firefox gets the text field.
 * Firefox for Android has its own native picker and keeps the native control,
 * as do Chrome, Safari and the Home Assistant companion apps (Android
 * WebView, WKWebView). A browser without `type="time"` support gets the text
 * field too.
 */
export function detectTimeEntryMode(
  userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
): "native" | "text" {
  if (typeof document !== "undefined") {
    const probe = document.createElement("input");
    probe.setAttribute("type", "time");
    if (probe.type !== "time") return "text";
  }
  const desktopFirefox = /\bFirefox\//.test(userAgent) && !/\bAndroid\b/.test(userAgent);
  return desktopFirefox ? "text" : "native";
}

/**
 * A time field that works with mouse, keyboard and touch in every browser.
 *
 * `value` is `HH:MM` (with `end-of-day`, also `24:00`). A `change` event is
 * fired from the element when the user commits a new value; read it from
 * `event.target.value`, as with a native `<input type="time">`.
 */
@safeCustomElement("hmip-time-input")
export class HmipTimeInput extends LitElement {
  /** The time as `HH:MM`. */
  @property() value = "";
  /** Accessible name of the field. */
  @property() label = "";
  @property() mode: TimeEntryMode = "auto";
  /** The field is the end of a period: 24:00 is a valid value. */
  @property({ type: Boolean, attribute: "end-of-day" }) endOfDay = false;

  /** The text field's content while it is being edited. */
  @state() private _draft?: string;
  /** The last committed text was not a time and was discarded. */
  @state() private _invalid = false;

  static styles = css`
    :host {
      display: block;
      min-width: 0;
    }

    input {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
    }

    input[aria-invalid="true"] {
      border-color: var(--error-color, #db4437) !important;
    }
  `;

  /**
   * The field holds typed text that is not a time. `value` still carries the
   * last valid time, so an editor must not save while this is set.
   */
  get invalid(): boolean {
    return this._invalid;
  }

  /** The mode in effect: `auto` resolved for this browser. */
  get resolvedMode(): "native" | "text" {
    return this.mode === "auto" ? detectTimeEntryMode() : this.mode;
  }

  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLInputElement>("input")?.focus(options);
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("value")) {
      this._draft = undefined;
      this._invalid = false;
    }
  }

  protected render() {
    if (this.resolvedMode === "native") {
      return html`
        <input
          part="input"
          type="time"
          aria-label=${this.label}
          .value=${this.endOfDay && this.value === END_OF_DAY ? NATIVE_END_OF_DAY : this.value}
          @change=${this._handleNativeChange}
        />
      `;
    }

    return html`
      <input
        part="input"
        type="text"
        inputmode="numeric"
        enterkeyhint="done"
        autocomplete="off"
        spellcheck="false"
        maxlength="5"
        placeholder="HH:MM"
        pattern=${ENTRY_PATTERN_ATTRIBUTE}
        aria-label=${this.label}
        aria-invalid=${this._invalid ? "true" : "false"}
        .value=${this._draft ?? this.value}
        @input=${this._handleTextInput}
        @change=${this._handleTextChange}
        @keydown=${this._handleTextKeydown}
      />
    `;
  }

  private _handleNativeChange(e: Event): void {
    e.stopPropagation();
    let value = (e.target as HTMLInputElement).value;
    if (this.endOfDay && value === NATIVE_END_OF_DAY) value = END_OF_DAY;
    this._commit(value);
  }

  private _handleTextInput(e: Event): void {
    this._draft = (e.target as HTMLInputElement).value;
    this._invalid = false;
  }

  private _handleTextKeydown(e: KeyboardEvent): void {
    if (e.key === "Enter") this._commitText(e.target as HTMLInputElement);
  }

  private _handleTextChange(e: Event): void {
    e.stopPropagation();
    this._commitText(e.target as HTMLInputElement);
  }

  /**
   * Commit the text field. A time is normalised to `HH:MM`. Anything else
   * stays in the field as typed and marks it invalid, so the user can correct
   * it; `value` is left unchanged and no `change` is fired. An emptied field
   * returns to the current value.
   */
  private _commitText(input: HTMLInputElement): void {
    const text = input.value;
    if (text.trim() === "") {
      this._draft = undefined;
      this._invalid = false;
      input.value = this.value;
      return;
    }
    const parsed = parseTimeEntry(text, this.endOfDay);
    if (parsed === null) {
      this._draft = text;
      this._invalid = true;
      return;
    }
    this._draft = undefined;
    this._invalid = false;
    input.value = parsed;
    this._commit(parsed);
  }

  private _commit(value: string): void {
    if (value === this.value) return;
    this.value = value;
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hmip-time-input": HmipTimeInput;
  }
}
