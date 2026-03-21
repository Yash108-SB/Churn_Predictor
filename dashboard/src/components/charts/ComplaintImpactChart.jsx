import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { AlertTriangle } from 'lucide-react';

export function ComplaintImpactChart({ data }) {
  const chartData = data.map(d => ({
    name: d.complained ?? d.label ?? 'Unknown',
    churnRate: Number((d.churnRate ?? 0).toFixed ? d.churnRate.toFixed(1) : Number(d.churnRate ?? 0).toFixed(1)),
    total: d.total,
    churned: d.churned,
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><AlertTriangle size={16} /> Complaint Impact on Churn</h3>
        <span className="subtitle">Churn rate comparison</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
          <Tooltip content={<CustomTooltip formatter={v => `${v}%`} />} />
          <Bar dataKey="churnRate" name="Churn Rate" radius={[8, 8, 0, 0]} maxBarSize={80}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={entry.name === 'Complained' ? '#f43f5e' : '#10b981'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
