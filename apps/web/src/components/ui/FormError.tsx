const ERROR_ICON = '⚠';

/** Erreur globale d'un formulaire : annoncée (`role="alert"`), icône décorative + texte, jamais la couleur seule. */
export function FormError({ message }: { readonly message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-control border-2 border-error bg-error-bg p-3 font-medium text-error"
    >
      <span aria-hidden="true">{ERROR_ICON}</span>
      <p>{message}</p>
    </div>
  );
}
