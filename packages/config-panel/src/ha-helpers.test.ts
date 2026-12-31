import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { installDialogStub, openDialog, answerDialog } from "@hmip/test-utils";

import { showConfirmationDialog, showPromptDialog } from "./ha-helpers";

const host = document.createElement("div");

/** Text a device name may hold: both quotes, an element and an entity. */
const NAME = `Lamp" data-probe="1' <b>x</b> &amp;`;

beforeAll(installDialogStub);
afterEach(() => document.querySelectorAll("dialog").forEach((dialog) => dialog.remove()));

describe("showPromptDialog", () => {
  it("offers the default value unchanged in a plain text field", async () => {
    const answer = showPromptDialog(host, { defaultValue: NAME });
    const input = openDialog().querySelector("input")!;

    expect(input.value).toBe(NAME);
    expect(input.getAttributeNames().sort()).toEqual(["class", "style", "type"]);

    answerDialog(true);
    await expect(answer).resolves.toBe(NAME);
  });

  it("shows every text as text", () => {
    void showPromptDialog(host, {
      title: `title ${NAME}`,
      text: `text ${NAME}`,
      inputLabel: `label ${NAME}`,
      confirmText: `confirm ${NAME}`,
      dismissText: `dismiss ${NAME}`,
    });
    const dialog = openDialog();

    expect(dialog.querySelector("b")).toBeNull();
    expect(dialog.querySelector("h2")!.textContent).toBe(`title ${NAME}`);
    expect(dialog.querySelector("p")!.textContent).toBe(`text ${NAME}`);
    expect(dialog.querySelector("label")!.textContent).toBe(`label ${NAME}`);
    expect(dialog.querySelector(".confirm")!.textContent).toBe(`confirm ${NAME}`);
    expect(dialog.querySelector(".dismiss")!.textContent).toBe(`dismiss ${NAME}`);
  });

  it("confirms with Enter and dismisses with null", async () => {
    const entered = showPromptDialog(host, { defaultValue: "a" });
    const input = openDialog().querySelector("input")!;
    input.value = "b";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await expect(entered).resolves.toBe("b");

    const dismissed = showPromptDialog(host, { defaultValue: "a" });
    answerDialog(false);
    await expect(dismissed).resolves.toBeNull();
    expect(document.querySelector("dialog")).toBeNull();
  });
});

describe("showConfirmationDialog", () => {
  it("shows every text as text", () => {
    void showConfirmationDialog(host, {
      title: `title ${NAME}`,
      text: `text ${NAME}`,
      confirmText: `confirm ${NAME}`,
      dismissText: `dismiss ${NAME}`,
      destructive: true,
    });
    const dialog = openDialog();

    expect(dialog.querySelector("b")).toBeNull();
    expect(dialog.querySelector("h2")!.textContent).toBe(`title ${NAME}`);
    expect(dialog.querySelector("p")!.textContent).toBe(`text ${NAME}`);
    expect(dialog.querySelector(".confirm")!.textContent).toBe(`confirm ${NAME}`);
    expect(dialog.querySelector(".dismiss")!.textContent).toBe(`dismiss ${NAME}`);
  });

  it("resolves with the answer and closes", async () => {
    for (const answer of [true, false]) {
      const result = showConfirmationDialog(host, { title: "?" });
      answerDialog(answer);
      await expect(result).resolves.toBe(answer);
      expect(document.querySelector("dialog")).toBeNull();
    }
  });
});
