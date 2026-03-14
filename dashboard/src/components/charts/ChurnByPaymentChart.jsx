import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { CreditCard } from 'lucide-react';

const COLORS = ['#6366f1', '#f43f5e', '#22d3ee', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899'];

export function ChurnByPaymentChart({ data }) {
  const chartData = data.map(d => ({
    name: d.paymentMode || 'Unknown',
    value: d.churned,
    total: d.total,
    churnRate: parseFloat(d.churnRate?.toFixed(1)),
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><CreditCard size={16} /> Churn by Payment Mode</h3>
        <span className="subtitle">Churned customer distribution</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={100}
            dataKey="value"
            nameKey="name"
            paddingAngle={3}
            stroke="none"
          >
            {chartData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload;
              return (
                <div className="custom-tooltip">
                  <div className="label">{d.name}</div>
                  <div className="item">Churned: {d.value}</div>
                  <div className="item">Total: {d.total}</div>
                  <div className="item">Churn Rate: {d.churnRate}%</div>
                </div>
              );
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
