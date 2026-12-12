export type Preset = {
  id: string;
  symbol: string;
  query: string;
  expected: string;
};

const FACE: Record<string, string> = {
  ALLOW: "Low risk",
  WARN: "Caution",
  BLOCK: "High risk",
  INCONCLUSIVE: "Missing data",
};

export function PresetChips({
  presets,
  disabled,
  onPick,
}: {
  presets: Preset[];
  disabled: boolean;
  onPick: (preset: Preset) => void;
}) {
  return (
    <div className="preset-grid" role="group" aria-label="Example questions">
      {presets.map((preset) => {
        return (
          <button
            key={preset.id}
            type="button"
            disabled={disabled}
            className="preset-button"
            onClick={() => onPick(preset)}
          >
            <span className="preset-symbol">{preset.symbol}</span>
            <span className="preset-label">{FACE[preset.expected] ?? preset.expected}</span>
          </button>
        );
      })}
    </div>
  );
}
