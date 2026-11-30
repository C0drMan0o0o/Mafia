type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: boolean;
  tone?: string;
  onChange: (value: number) => void;
};

/** Thumb-sized − / + control for counts and timers. */
export function Stepper({ label, value, min, max, step = 1, format = String, disabled, tone = "text-bone", onChange }: Props) {
  const button =
    "grid size-11 place-items-center rounded-full border border-bone/15 bg-smoke text-xl text-bone transition active:scale-90 hover:border-bone/40 disabled:opacity-30 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className={`font-medium ${tone}`}>{label}</span>
      <div className="flex items-center gap-3" role="group" aria-label={label}>
        <button
          type="button"
          className={button}
          disabled={disabled || value - step < min}
          onClick={() => onChange(value - step)}
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <output aria-live="polite" className="min-w-12 text-center font-display text-2xl tabular-nums">
          {format(value)}
        </output>
        <button
          type="button"
          className={button}
          disabled={disabled || value + step > max}
          onClick={() => onChange(value + step)}
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
