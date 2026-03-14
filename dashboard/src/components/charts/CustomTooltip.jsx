export function CustomTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="custom-tooltip">
      <div className="label">{label}</div>
      {payload.map((entry, i) => (
        <div key={i} className="item">
          <span className="dot" style={{ background: entry.color }} />
          <span>{entry.name}: {formatter ? formatter(entry.value) : entry.value}</span>
        </div>
      ))}
    </div>
  );
}
