import { useEffect, useState } from "react";
import { FluidType } from "@/components/ui/fluid-type";

/** Interactive WebGL2 FluidType showcase on the homepage. */
export function Cta() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <section
      className="relative h-[34svh] min-h-[220px] sm:h-[60svh] sm:min-h-[380px] max-h-[580px] w-full overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Host Grotesk', sans-serif" }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@300..800&display=swap');`}</style>

      <FluidType
        lines={["CREARE MIND"]}
        aberration={50}
        spill={0.16}
        linger={1}
        swirl={1}
        scale={isMobile ? 0.94 : 0.62}
        className="font-bold tracking-[-0.04em]"
      />
    </section>
  );
}
