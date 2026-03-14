import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Users } from 'lucide-react';

const COLORS = ['#6366f1', '#ec4899'];

export function ChurnByGenderChart({ data }) {
  const chartData = data.map(d => ({
    name: d.gender || 'Unknown',
    total: d.total,
    churned: d.churned,
    churnRate: parseFloat(d.churnRate?.toFixed(1)),
  }));

  return (
    <div className="chart-card animate-in">
      <div className="chart-card-header">
        <h3><Users size={16} /> Churn by Gender</h3>
        <span className="subtitle">Gender-wise churn distribution</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={95}
            dataKey="churned"
            nameKey="name"
            paddingAngle={4}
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
                  <div className="item">Total: {d.total}</div>
                  <div className="item">Churned: {d.churned}</div>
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
