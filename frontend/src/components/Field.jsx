// Labelled input with inline error message
export default function Field({ label, error, hint, children }) {
  return (
    <label>{label}
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}
