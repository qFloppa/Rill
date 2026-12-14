import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

/**
 * Mechanical chronograph-style rolling digits.
 * Keeps exact, unmodified textContent in the DOM for screen readers, copy/paste,
 * and automated assertions while animating each digit column on the GPU via ::before.
 */
export function RollingNumber({
  value,
  className = "",
  flashOnChange = false,
  testId,
}: {
  value: string;
  className?: string;
  flashOnChange?: boolean;
  testId?: string;
}) {
  const previous = useRef(value);
  const [flashing, setFlashing] = useState(false);

  useEffect(() => {
    if (!flashOnChange || previous.current === value) {
      previous.current = value;
      return;
    }
    previous.current = value;
    setFlashing(true);
    const timeout = window.setTimeout(() => setFlashing(false), 360);
    return () => window.clearTimeout(timeout);
  }, [value, flashOnChange]);

  const chars = Array.from(value);
  // Key digits from the right so decimal places stay aligned when integer length changes.
  const total = chars.length;

  return (
    <span
      className={`rolling-number ${flashing ? "is-flashing" : ""} ${className}`.trim()}
      data-testid={testId}
    >
      {chars.map((char, index) => {
        const rightIndex = total - index;
        if (char >= "0" && char <= "9") {
          return (
            <span
              key={`d-${rightIndex}`}
              className="odometer-digit"
              style={{ "--digit": Number(char) } as CSSProperties}
            >
              {char}
            </span>
          );
        }
        return (
          <span key={`s-${rightIndex}-${char}`} className="odometer-static">
            {char}
          </span>
        );
      })}
    </span>
  );
}
