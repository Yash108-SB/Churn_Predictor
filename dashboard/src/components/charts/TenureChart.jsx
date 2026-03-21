import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { Clock } from 'lucide-react';

export function TenureChart({ data }) {
  const chartData = data.map(d => ({
    name: String(d.range ?? d.label ?? 'Unknown'),
    churned: Number(d.churned ?? 0),
    retained: Number(d.retained ?? 0),
    total: Number(d.total ?? 0),
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><Clock size={16} /> Tenure Distribution vs Churn</h3>
        <span className="subtitle">Months with the platform</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <defs>
            <linearGradient id="colorRetained" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorChurned" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
          <Area type="monotone" dataKey="retained" name="Retained" stroke="#10b981" fill="url(#colorRetained)" strokeWidth={2} />
          <Area type="monotone" dataKey="churned" name="Churned" stroke="#f43f5e" fill="url(#colorChurned)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
