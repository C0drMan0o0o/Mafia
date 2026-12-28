import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "brass";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  isLoading?: boolean;
  block?: boolean;
};

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-blood text-bone shadow-[0_10px_30px_-10px_rgb(163_22_31/0.8)] hover:bg-blood-bright active:bg-blood disabled:bg-soot disabled:text-ash disabled:shadow-none",
  brass:
    "bg-brass text-ink shadow-[0_10px_30px_-12px_rgb(201_162_74/0.7)] hover:brightness-110 disabled:bg-soot disabled:text-ash disabled:shadow-none",
  secondary:
    "border border-bone/25 bg-smoke/60 text-bone hover:border-bone/50 hover:bg-smoke disabled:text-ash disabled:border-soot",
  ghost: "text-ash hover:text-bone disabled:text-soot",
};

export function Button({
  variant = "primary",
  isLoading = false,
  block = false,
  className = "",
  disabled,
  children,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={[
        "relative inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold tracking-wide",
        "transition-[transform,background-color,border-color,filter] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass",
        VARIANTS[variant],
        block ? "w-full" : "",
        className,
      ].join(" ")}
      {...rest}
    >
      {isLoading && (
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
