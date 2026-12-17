interface ViewToggleProps<V extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: V; readonly label: string }[];
  readonly value: V;
  readonly onChange: (value: V) => void;
}

/** Bascule entre vues : groupe de boutons natifs exposant la vue active par `aria-pressed`. */
export function ViewToggle<V extends string>({
  label,
  options,
  value,
  onChange,
}: ViewToggleProps<V>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex overflow-hidden rounded-control border border-border"
    >
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={`min-h-11 px-4 font-medium ${
              pressed ? 'bg-accent text-on-accent' : 'bg-surface text-ink hover:bg-accent-soft'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
