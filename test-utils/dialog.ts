/**
 * Helpers for the native `<dialog>` the config panel asks its questions with.
 */

/** Give jsdom's `<dialog>` the modal methods it lacks. Idempotent. */
export function installDialogStub(): void {
  const proto = HTMLDialogElement.prototype;
  proto.showModal ??= function showModal(this: HTMLDialogElement): void {
    this.open = true;
  };
  proto.close ??= function close(this: HTMLDialogElement): void {
    this.open = false;
  };
}

/** The open dialog; throws when the code under test asked nothing. */
export function openDialog(): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>("dialog");
  if (!dialog) throw new Error("No dialog is open.");
  return dialog;
}

/** Press the confirm or the dismiss button of the open dialog. */
export function answerDialog(confirm: boolean): void {
  openDialog()
    .querySelector<HTMLButtonElement>(confirm ? ".confirm" : ".dismiss")!
    .click();
}
