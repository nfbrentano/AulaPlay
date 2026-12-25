// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/ui";

(globalThis as { React?: typeof React }).React = React;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("janela que sai da página", () => {
  it("é fechada antes de sair, para o navegador devolver o foco", () => {
    const connectedAtClose: boolean[] = [];
    const close = HTMLDialogElement.prototype.close;
    const spy = vi
      .spyOn(HTMLDialogElement.prototype, "close")
      .mockImplementation(function (this: HTMLDialogElement, value?: string) {
        connectedAtClose.push(this.isConnected);
        close.call(this, value);
      });
    const box = document.body.appendChild(document.createElement("div"));
    const root = createRoot(box);

    act(() => root.render(createElement(Dialog, { open: true, onClose: () => {}, title: "Prévia" })));
    expect(box.querySelector("dialog")?.open).toBe(true);
    act(() => root.render(null));

    expect(connectedAtClose).toEqual([true]);
    spy.mockRestore();
    act(() => root.unmount());
    box.remove();
  });
});
