interface DashboardMetricProps {
  label: string;
  value: string;
  note: string;
  tone?: "neutral" | "success" | "warning" | "risk";
}

export default function DashboardMetric({ label, value, note, tone = "neutral" }: DashboardMetricProps) {
  return (
    <div className="dashboard-metric" data-tone={tone}>
      <p className="dashboard-metric__label">{label}</p>
      <p className={`dashboard-metric__value${value.length > 8 ? " dashboard-metric__value--compact" : ""}`}>
        {value}
      </p>
      <p className="dashboard-metric__note">{note}</p>
    </div>
  );
}
