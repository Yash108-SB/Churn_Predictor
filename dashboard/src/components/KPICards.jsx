import { Users, UserX, TrendingDown, Star, Clock, DollarSign, AlertTriangle, BarChart3, ShieldAlert } from 'lucide-react';

export function KPICards({ kpis }) {
  const highRiskCount = kpis.highRiskCount ?? 0;

  const cards = [
    {
      label: 'Total Customers',
      value: kpis.totalCustomers?.toLocaleString(),
      sub: 'In prediction database',
      color: 'indigo',
      icon: <Users size={18} />,
    },
    {
      label: 'Churned Customers',
      value: kpis.churnedCustomers?.toLocaleString(),
      sub: `${kpis.churnRate}% churn rate`,
      color: 'rose',
      icon: <UserX size={18} />,
    },
    {
      label: 'Retention Rate',
      value: `${(100 - kpis.churnRate).toFixed(1)}%`,
      sub: `${kpis.nonChurned?.toLocaleString()} retained`,
      color: 'emerald',
      icon: <TrendingDown size={18} />,
    },
    {
      label: 'Avg Satisfaction',
      value: `${kpis.avgSatisfaction} / 5`,
      sub: 'Customer satisfaction score',
      color: 'amber',
      icon: <Star size={18} />,
    },
    {
      label: 'Avg Tenure',
      value: `${kpis.avgTenure} mo`,
      sub: 'Average customer lifetime',
      color: 'cyan',
      icon: <Clock size={18} />,
    },
    {
      label: 'Avg Cashback',
      value: `₹${parseFloat(kpis.avgCashback).toLocaleString()}`,
      sub: 'Per customer average',
      color: 'emerald',
      icon: <DollarSign size={18} />,
    },
    {
      label: 'Complaint Rate',
      value: `${kpis.complaintRate}%`,
      sub: `${kpis.complainants?.toLocaleString()} customers`,
      color: 'rose',
      icon: <AlertTriangle size={18} />,
    },
    {
      label: 'Avg Churn Prob',
      value: `${(parseFloat(kpis.avgChurnProbability) * 100).toFixed(1)}%`,
      sub: 'Model confidence',
      color: 'amber',
      icon: <BarChart3 size={18} />,
    },
    {
      label: 'High-Risk Customers',
      value: highRiskCount.toLocaleString(),
      sub: 'Churn probability ≥ 90%',
      color: 'rose',
      icon: <ShieldAlert size={18} />,
    },
  ];

  return (
    <div className="kpi-grid">
      {cards.map((card, i) => (
        <div key={i} className={`kpi-card ${card.color} animate-in`}>
          <div className="kpi-header">
            <span className="kpi-label">{card.label}</span>
            <div className={`kpi-icon ${card.color}`}>{card.icon}</div>
          </div>
          <div className="kpi-value">{card.value}</div>
          <div className="kpi-sub">{card.sub}</div>
        </div>
      ))}
    </div>
  );
}
