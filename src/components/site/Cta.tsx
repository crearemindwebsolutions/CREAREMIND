import { FluidType } from "@/components/ui/fluid-type";

/** Interactive WebGL2 FluidType showcase on the homepage. */
export function Cta() {
  return (
    <section
      className="relative h-[60svh] min-h-[380px] max-h-[580px] w-full overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Host Grotesk', sans-serif" }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@300..800&display=swap');`}</style>

      <FluidType
        lines={["CREARE MIND"]}
        aberration={50}
        spill={0.16}
        linger={1}
        swirl={1}
        scale={0.62}
        className="font-bold tracking-[-0.04em]"
      />
    </section>
  );
}
