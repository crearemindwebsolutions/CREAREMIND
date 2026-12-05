import { BRAND } from "./data";

export function LogoMark({
  className = "h-4 w-auto sm:h-5 lg:h-6",
  variant = "white",
}: {
  className?: string;
  variant?: "white" | "black";
}) {
  const src = variant === "black" ? "/logo-black.png" : "/logo-white.png";
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className={`${className} w-auto object-contain select-none`}
    />
  );
}

export function Logo({
  variant = "white",
  className = "",
}: {
  variant?: "white" | "black";
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 sm:gap-2.5 ${className}`}>
      <LogoMark variant={variant} />
      <span
        className={`whitespace-nowrap text-[13.5px] sm:text-[15px] font-bold tracking-[0.08em] lg:text-[17px] ${
          variant === "black" ? "text-neutral-900" : "text-white"
        }`}
        style={{ fontFamily: "Syne, sans-serif" }}
      >
        {BRAND}
      </span>
    </span>
  );
}
