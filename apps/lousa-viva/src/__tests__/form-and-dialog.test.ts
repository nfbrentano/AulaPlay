import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmDialog, Dialog, Field } from "@/components/ui";
import { getMessages } from "@/lib/i18n";

(globalThis as { React?: typeof React }).React = React;

const COMPONENTS = resolve(process.cwd(), "src/components");

const files = readdirSync(COMPONENTS, { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".tsx"))
  .map((name) => {
    const path = join(COMPONENTS, name);
    return {
      name: relative(COMPONENTS, path),
      source: readFileSync(path, "utf8"),
    };
  });

/** Opening tags of `tag`, up to the line that closes them. */
function openingTags(source: string, tag: string): string[] {
  return [
    ...source.matchAll(new RegExp(`<${tag}\\b[\\s\\S]*?\\n\\s*/?>`, "g")),
  ].map((match) => match[0]);
}

/** Raw `<button>` per file. Every entry is explained in docs/design-system.md. */
const RAW_BUTTONS: Record<string, number> = {
  "AdminClient.tsx": 5,
  "AnagramBoard.tsx": 2,
  "CryptoHackStudentPanels.tsx": 4,
  "FlashCardsStage.tsx": 1,
  "GameshowBonusStage.tsx": 1,
  "LanguageToggle.tsx": 1,
  "LobbyClient.tsx": 2,
  "MemoryBoardClient.tsx": 2,
  "OpenTheBoxBoard.tsx": 1,
  "SavedDecksOrganizer.tsx": 3,
  "SpeakingCardsStage.tsx": 1,
  "SpinWheelStage.tsx": 1,
  "StudentControllerClient.tsx": 2,
  "ThemeToggle.tsx": 1,
  "TugOfWarStage.tsx": 1,
  "UnjumbleBoard.tsx": 2,
  "arena/ArenaStageContent.tsx": 2,
  "game/GameScoreBoard.tsx": 1,
  "ui/GameButton.tsx": 1,
};

describe("Field", () => {
  const render = (props: object, tag = "input") =>
    renderToString(
      createElement(() =>
        Field({
          id: "f",
          label: "E-mail",
          ...props,
          children: (control) => createElement(tag, control),
        }),
      ),
    );

  it.each(["input", "select", "textarea"])("CT02: label points to the %s", (tag) => {
    const html = render({}, tag);
    expect(html).toContain('for="f"');
    expect(html).toMatch(new RegExp(`<${tag}[^>]* ?id="f"`));
    expect(html).not.toContain("aria-describedby");
    expect(html).not.toContain("aria-invalid");
  });

  it("CT01: error and hint describe the control", () => {
    const html = render({ error: "Informe o e-mail.", hint: "Da escola" });
    expect(html).toContain('aria-describedby="f-error f-hint"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/<p id="f-error" role="alert"[^>]*>Informe o e-mail\./);
    expect(html).toMatch(/<p id="f-hint"[^>]*>Da escola/);
  });

  it("CA07: control has a 44px target and 16px text", () => {
    const html = render({});
    expect(html).toContain("min-h-[44px]");
    expect(html).toContain("text-base");
    expect(html).not.toMatch(/sm:text-(xs|sm)/);
  });
});

describe("Dialog", () => {
  it("CA03: names the window by its title and lets the browser close it", () => {
    const html = renderToString(
      createElement(Dialog, { open: false, onClose() {}, title: "Título" }),
    );
    const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain('closedby="any"');
    expect(html).toContain('aria-label="Fechar"');
  });

  it("does not close while an action is running", () => {
    const html = renderToString(
      ConfirmDialog({
        open: true,
        title: "Excluir?",
        confirmLabel: "Excluir baralho",
        cancelLabel: "Manter baralho",
        busy: true,
        onConfirm() {},
        onCancel() {},
        children: "Texto",
      }),
    );
    expect(html).toContain('closedby="none"');
    expect(html.match(/ disabled=""/g)).toHaveLength(3);
  });
});

describe("components follow the interface guide", () => {
  it("CA03: every window goes through Dialog", () => {
    const offenders = files
      .filter(({ name }) => name !== "ui/Dialog.tsx")
      .filter(({ source }) => /<dialog\b|role="dialog"/.test(source))
      .map(({ name }) => name);
    expect(offenders).toEqual([]);
  });

  it("CA02: every text field, select and textarea goes through Field", () => {
    const offenders = files.flatMap(({ name, source }) =>
      ["input", "select", "textarea"]
        .flatMap((tag) => openingTags(source, tag))
        .filter(
          (tag) =>
            !tag.includes("{...control}") &&
            !/type="(checkbox|radio|color|file)"/.test(tag),
        )
        .map((tag) => `${name}: ${tag.slice(0, 80)}`),
    );
    expect(offenders).toEqual([]);
  });

  it("CT05: raw buttons are only the documented exceptions", () => {
    const counts = Object.fromEntries(
      files
        .map(({ name, source }) => [
          name,
          source.match(/<button\b/g)?.length ?? 0,
        ])
        .filter(([, count]) => count !== 0),
    );
    expect(counts).toEqual(RAW_BUTTONS);
  });

  it("CA06: destructive actions are confirmed before they run", () => {
    const source = (name: string) =>
      files.find((file) => file.name === name)!.source;
    for (const [name, direct] of [
      ["SavedDecksOrganizer.tsx", /onClick=\{\(\) => (onDeleteDeck|handleDeleteFolder)\(/],
      ["LauncherClient.tsx", /onClick=\{[^}]*deleteLiveRoom\(/],
      ["LobbyShareDevicesPanel.tsx", /onClick=\{[^}]*handleCloseRoom\(/],
      ["AdminClient.tsx", /onClick=\{[^}]*handleDelete(Key|Teacher)\(/],
      ["QuestionReviewDrawer.tsx", /onClick=\{[^}]*DELETE_QUESTION/],
    ] as const) {
      expect(source(name), name).toContain("<ConfirmDialog");
      expect(source(name), name).not.toMatch(direct);
    }
  });

  it("CA08: new texts exist in both languages", () => {
    const pt = getMessages("pt-BR");
    const en = getMessages("en-US");
    for (const section of ["confirm", "adminAiKeys"] as const) {
      expect(Object.keys(en[section])).toEqual(Object.keys(pt[section]));
    }
    expect(JSON.stringify([en.confirm, en.adminAiKeys])).not.toMatch(
      /[ãõçáéíóúêô]/i,
    );
  });
});
