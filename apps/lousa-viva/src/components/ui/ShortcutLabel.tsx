/**
 * Button label whose trailing "(key)" is hidden on touch-only devices, where
 * there is no keyboard to press.
 */
export function ShortcutLabel({ text }: { text: string }) {
  const [, label, shortcut] = /^(.*?)(\s*\([^()]*\))$/.exec(text) ?? [];
  if (!shortcut) return <>{text}</>;
  return (
    <span>
      {label}
      <span className="pointer-fine-only">{shortcut}</span>
    </span>
  );
}
