/**
 * Answer the file picker a component opens: `open` triggers it, and the picker
 * gets one JSON file with `content`. Resolves when its handler is done.
 */
export async function pickFile(
  open: () => unknown,
  content: string,
  name = "import.json",
): Promise<void> {
  const file = {
    name,
    type: "application/json",
    size: content.length,
    text: async () => content,
  };
  const original = HTMLInputElement.prototype.click;
  const pickers: HTMLInputElement[] = [];
  HTMLInputElement.prototype.click = function click(this: HTMLInputElement): void {
    pickers.push(this);
  };
  try {
    open();
  } finally {
    HTMLInputElement.prototype.click = original;
  }
  const picker = pickers.at(-1);
  if (!picker) throw new Error("No file picker was opened.");
  Object.defineProperty(picker, "files", { configurable: true, value: [file] });
  picker.dispatchEvent(new Event("change"));
  // The handler runs on promises only; give it a turn to get as far as it can.
  await new Promise((resolve) => setTimeout(resolve, 0));
}
