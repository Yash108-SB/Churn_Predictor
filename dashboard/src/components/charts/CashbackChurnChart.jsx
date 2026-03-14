import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { DollarSign } from 'lucide-react';

export function CashbackChurnChart({ data }) {
  const chartData = data.map(d => ({
    name: typeof d.range === 'number' ? `₹${d.range}` : `₹${d.range}`,
    churned: d.churned,
    retained: d.retained,
    churnRate: parseFloat(d.churnRate?.toFixed(1)),
  }));

  return (
    <div className="chart-card full-width animate-in">
      <div className="chart-card-header">
        <h3><DollarSign size={16} /> Cashback Amount vs Churn</h3>
        <span className="subtitle">Customer retention by cashback bucket</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
          <Bar dataKey="retained" name="Retained" stackId="a" fill="#6366f1" maxBarSize={45} />
          <Bar dataKey="churned" name="Churned" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={45} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
