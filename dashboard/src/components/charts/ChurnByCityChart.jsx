import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { Building2 } from 'lucide-react';

export function ChurnByCityChart({ data }) {
  const chartData = data.map(d => ({
    name: `Tier ${d.cityTier}`,
    total: d.total,
    churned: d.churned,
    retained: d.total - d.churned,
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><Building2 size={16} /> Churn by City Tier</h3>
        <span className="subtitle">Churned vs Retained</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
          <Bar dataKey="retained" name="Retained" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={60} />
          <Bar dataKey="churned" name="Churned" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={60} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
