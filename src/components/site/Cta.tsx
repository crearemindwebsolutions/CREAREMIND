import { useEffect, useState } from "react";
import { FluidType } from "@/components/ui/fluid-type";

/** Interactive WebGL2 FluidType showcase on the homepage. */
export function Cta() {
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <section
      className="relative h-[32svh] min-h-[200px] md:h-[46svh] md:min-h-[320px] max-h-[460px] w-full overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Host Grotesk', sans-serif" }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@300..800&display=swap');`}</style>

      <FluidType
        lines={["CREARE MIND"]}
        aberration={50}
        spill={0.16}
        linger={1}
        swirl={1}
        outline={isCompact ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.34)"}
        scale={isCompact ? 0.84 : 0.78}
        className="font-bold tracking-[-0.04em]"
      />
    </section>
  );
}
