type Props = {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export function Toggle({ label, description, checked, disabled, onChange }: Props) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
      <span>
        <span className="block font-medium text-bone">{label}</span>
        {description && <span className="block text-sm text-ash">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass disabled:opacity-40 ${
          checked ? "border-brass bg-brass/80" : "border-bone/20 bg-soot"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0.5 left-0.5 size-5.5 rounded-full bg-bone shadow transition-transform duration-200 ease-out ${
            checked ? "translate-x-5" : ""
          }`}
        />
      </button>
    </label>
  );
}
