import { Logo } from "@/components/site/Logo";

/**
 * Full-screen maintenance screen displayed across all routes while site maintenance is active.
 */
export function UnderMaintenanceScreen() {
  return (
    <main className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-[#07080a] px-6 py-12 text-center text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(56,189,248,0.12),transparent_60%)]"
      />

      <div className="relative z-10 flex max-w-lg flex-col items-center">
        <Logo variant="white" className="mb-8 scale-110 sm:scale-125" />

        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Under Maintenance
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-white/65 sm:text-base">
          Creare Mind is currently undergoing scheduled maintenance. Please check back shortly.
        </p>

        <p className="mt-4 text-xs leading-relaxed text-white/55">
          To apply for an internship, please send your resume on WhatsApp to{" "}
          <a
            href="https://wa.me/916382068495"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-white/85 underline underline-offset-2 hover:text-white transition-colors"
          >
            +91 63820 68495
          </a>
          .
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-white/50">
          <a
            href="mailto:crearemindwebsolutions@gmail.com"
            className="hover:text-white transition-colors"
          >
            crearemindwebsolutions@gmail.com
          </a>
          <span aria-hidden="true">•</span>
          <a
            href="tel:+916382068495"
            className="hover:text-white transition-colors"
          >
            +91 63820 68495
          </a>
        </div>
      </div>
    </main>
  );
}

export default UnderMaintenanceScreen;
