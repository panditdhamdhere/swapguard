export function ChatInput({
  value,
  disabled,
  onChange,
  onSubmit,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="query-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label className="sr-only" htmlFor="swap-question">
        The swap on your mind
      </label>
      <input
        id="swap-question"
        value={value}
        maxLength={300}
        disabled={disabled}
        autoComplete="off"
        placeholder="Can I safely swap 500 USDC into JUP?"
        className="query-input"
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="submit"
        disabled={disabled}
        className="primary-button"
      >
        Run check
      </button>
    </form>
  );
}
