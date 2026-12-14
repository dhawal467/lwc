import { STAGE_COLORS, STAGE_LABELS, STATUS_CONFIG } from "@/lib/design-constants";

type StatusBadgeProps = {
  status: string;
};

const STATUS_STYLE: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  draft:            { bg: "bg-surface-raised", text: "text-text-muted",  border: "border-border",        dot: "bg-text-muted" },
  confirmed:        { bg: "bg-info-soft",      text: "text-info",        border: "border-info/25",       dot: "bg-info" },
  in_production:    { bg: "bg-warning-soft",   text: "text-warning",     border: "border-warning/30",    dot: "bg-warning animate-pulse" },
  on_hold:          { bg: "bg-warning-soft",   text: "text-warning",     border: "border-warning/35",    dot: "bg-warning" },
  qc_passed:        { bg: "bg-success-soft",   text: "text-success",     border: "border-success/25",    dot: "bg-success" },
  completed:        { bg: "bg-success-soft",   text: "text-success",     border: "border-success/35",    dot: "bg-success" },
  cancelled:        { bg: "bg-danger-soft",    text: "text-danger",      border: "border-danger/25",     dot: "bg-danger" },
  dispatched:       { bg: "bg-success-soft",   text: "text-success",     border: "border-success/25",    dot: "bg-success" },
  partial_dispatch: { bg: "bg-warning-soft",   text: "text-warning",     border: "border-warning/25",    dot: "bg-warning" },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? { label: status };
  const style = STATUS_STYLE[status] ?? {
    bg: "bg-surface-raised",
    text: "text-text-muted",
    border: "border-border",
    dot: "bg-text-muted",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-semibold uppercase tracking-wider border whitespace-nowrap ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}

type StageBadgeProps = {
  stageKey: string;
};

export function StageBadge({ stageKey }: StageBadgeProps) {
  const colors = STAGE_COLORS[stageKey];
  const label = STAGE_LABELS[stageKey] ?? stageKey;

  if (!colors) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-mono font-medium bg-surface-raised text-text-muted border border-border whitespace-nowrap">
        {label}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-semibold uppercase tracking-wider border whitespace-nowrap"
      style={{
        backgroundColor: colors.light + "1F",
        color: colors.light,
        borderColor: colors.light + "45",
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: colors.light }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
