/**
 * Decides whether Space/Enter belong to the focused control or to a game
 * shortcut. A control reached by keyboard keeps its native activation; one
 * that only holds focus because it was clicked does not, so shortcuts keep
 * working for teachers who drive the arena with the mouse.
 */
const CONTROL_SELECTOR = "button, a[href], summary, [role='button']";

let clickedControl: unknown = null;

function closestControl(target: EventTarget | null): unknown {
  const element = target as { closest?: (selector: string) => unknown } | null;
  return element?.closest?.(CONTROL_SELECTOR) ?? null;
}

export function trackClickedControl(root: EventTarget): () => void {
  const onPointerDown = (event: Event) => {
    clickedControl = closestControl(event.target);
  };
  const onKeyDown = (event: Event) => {
    if ((event as KeyboardEvent).key === "Tab") clickedControl = null;
  };

  root.addEventListener("pointerdown", onPointerDown, true);
  root.addEventListener("keydown", onKeyDown, true);
  return () => {
    root.removeEventListener("pointerdown", onPointerDown, true);
    root.removeEventListener("keydown", onKeyDown, true);
    clickedControl = null;
  };
}

export function keyBelongsToFocusedControl(event: {
  key: string;
  target: EventTarget | null;
}): boolean {
  if (event.key !== " " && event.key !== "Enter") return false;
  const control = closestControl(event.target);
  return control !== null && control !== clickedControl;
}
