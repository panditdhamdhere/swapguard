import { presetChipLabel } from "@/lib/ui";

export type Preset = {
  id: string;
  symbol: string;
  query: string;
  expected: string;
};

const FACE: Record<string, { title: string; face: string }> = {
  ALLOW: { title: "Go", face: "bg-emerald-400/15 text-emerald-200" },
  WARN: { title: "Slow down", face: "bg-amber-300/15 text-amber-100" },
  BLOCK: { title: "Stop", face: "bg-rose-400/15 text-rose-100" },
  INCONCLUSIVE: { title: "No data", face: "bg-slate-400/15 text-slate-100" },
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
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Example questions">
      {presets.map((preset) => {
        const face = FACE[preset.expected] ?? { title: preset.expected, face: "bg-white/10 text-white" };
        return (
          <button
            key={preset.id}
            type="button"
            disabled={disabled}
            className="min-h-24 rounded-2xl border border-white/10 bg-[#0c1224] p-4 text-left hover:border-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8eb6ff] disabled:opacity-50"
            onClick={() => onPick(preset)}
          >
            <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${face.face}`}>{face.title}</span>
            <span className="mt-3 block text-sm text-[#d5def6]">{presetChipLabel(preset)}</span>
          </button>
        );
      })}
    </div>
  );
}
