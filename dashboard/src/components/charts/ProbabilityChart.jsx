import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { BarChart3 } from 'lucide-react';

export function ProbabilityChart({ data }) {
  const chartData = data.map(d => {
    const bucket = d.range ?? d.label;
    const rangeStart = typeof bucket === 'number' ? bucket : Number(bucket);
    const label = typeof bucket === 'number'
      ? `${(bucket * 100).toFixed(0)}%`
      : String(bucket ?? 'Unknown');
    return {
      name: label,
      count: Number(d.count ?? 0),
      raw: rangeStart,
    };
  });

  const getColor = (val) => {
    if (typeof val !== 'number') return '#6366f1';
    if (val >= 0.7) return '#f43f5e';
    if (val >= 0.4) return '#f59e0b';
    return '#10b981';
  };

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><BarChart3 size={16} /> Churn Probability Distribution</h3>
        <span className="subtitle">Model prediction confidence</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]} maxBarSize={45}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={getColor(entry.raw)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
