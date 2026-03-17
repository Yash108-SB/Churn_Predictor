import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CustomTooltip } from './CustomTooltip';
import { ShoppingBag } from 'lucide-react';

const COLORS = ['#f43f5e', '#f97316', '#f59e0b', '#22d3ee', '#6366f1', '#8b5cf6', '#10b981'];

export function ChurnByCategoryChart({ data }) {
  const chartData = data.map(d => {
    const raw = d.category ?? d._id ?? '';
    const name = (typeof raw === 'string' && raw.trim().length > 0) ? raw.trim() : 'Fashion';
    return {
      name,
      churnRate: parseFloat(d.churnRate?.toFixed(1)),
      total: d.total,
      churned: d.churned,
    };
  });

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><ShoppingBag size={16} /> Churn by Product Category</h3>
        <span className="subtitle">Churn rate %</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
          <Tooltip content={<CustomTooltip formatter={v => `${v}%`} />} />
          <Bar dataKey="churnRate" name="Churn Rate" radius={[6, 6, 0, 0]} maxBarSize={50}>
            {chartData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
