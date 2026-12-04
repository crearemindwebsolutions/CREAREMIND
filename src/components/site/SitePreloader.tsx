import { useEffect, useState } from "react";
import { RootPendingSkeleton } from "../ui/SiteSkeletons";

/**
 * Initial page load / refresh skeleton loader.
 * Replaces the splash screen with a layout-matched skeleton until hydration settles.
 */
export function SitePreloader() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let removeTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      setFading(true);
      removeTimer = setTimeout(() => {
        setVisible(false);
      }, 300);
    }, 350);

    return () => {
      clearTimeout(timer);
      if (removeTimer) clearTimeout(removeTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      style={{
        zIndex: 99999,
        transition: "opacity 300ms cubic-bezier(0.16, 1, 0.3, 1)",
        opacity: fading ? 0 : 1,
        pointerEvents: fading ? "none" : "auto",
      }}
      className="fixed inset-0 overflow-hidden select-none"
    >
      <RootPendingSkeleton />
    </div>
  );
}

export default SitePreloader;
