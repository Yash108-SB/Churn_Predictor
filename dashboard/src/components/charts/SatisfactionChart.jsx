import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { Star } from 'lucide-react';

export function SatisfactionChart({ data }) {
  const chartData = data.map(d => ({
    name: `Score ${d.score}`,
    churned: d.churned,
    retained: d.retained,
    total: d.total,
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><Star size={16} /> Satisfaction Score vs Churn</h3>
        <span className="subtitle">Distribution by score</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
          <Bar dataKey="retained" name="Retained" stackId="a" fill="#10b981" maxBarSize={45} />
          <Bar dataKey="churned" name="Churned" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={45} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
