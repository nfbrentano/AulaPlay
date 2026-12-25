"use client";

import { useEffect, useState } from "react";

/**
 * Screen-reader announcements. The region stays mounted and receives the text
 * afterwards: one that appears already filled is often not read.
 */
export function LiveRegion({ message }: { message: string }) {
  const [text, setText] = useState("");
  useEffect(() => setText(message), [message]);
  return (
    <p role="status" className="visually-hidden">
      {text}
    </p>
  );
}
