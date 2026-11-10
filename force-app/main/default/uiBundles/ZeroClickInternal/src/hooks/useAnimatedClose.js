import { useCallback, useEffect, useRef, useState } from "react";

// Matches the exit animations in theme.css (zc-fade-out / zc-pop-out).
export const EXIT_ANIMATION_MS = 150;

/**
 * Lets a dialog or menu play its exit animation before it is removed.
 * Returns [closing, requestClose]: render the "is-closing" class while closing is true;
 * onClose runs once the animation has finished.
 * @param {() => void} onClose
 * @returns {[boolean, () => void]}
 */
export function useAnimatedClose(onClose) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(null);
  const latestOnClose = useRef(onClose);
  latestOnClose.current = onClose;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const requestClose = useCallback(() => {
    if (timer.current) return;
    setClosing(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setClosing(false);
      latestOnClose.current?.();
    }, EXIT_ANIMATION_MS);
  }, []);

  return /** @type {[boolean, () => void]} */ ([closing, requestClose]);
}
