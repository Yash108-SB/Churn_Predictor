import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { RefreshCw } from 'lucide-react';

const PERSONA_CONFIG = {
  'Unhappy Churner': { emoji: '😤', gradient: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)', desc: 'Complained, low satisfaction, and churned' },
  'High-Risk Churner': { emoji: '🔥', gradient: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)', desc: 'High churn probability (>70%)' },
  'Moderate-Risk': { emoji: '⚠️', gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', desc: 'Predicted to churn, moderate confidence' },
  'Loyal Champion': { emoji: '🏆', gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', desc: 'High satisfaction, long tenure, retained' },
  'Deal Seeker': { emoji: '🎯', gradient: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', desc: 'Heavy coupon users, retained' },
  'New Customer': { emoji: '🌱', gradient: 'linear-gradient(135deg, #22d3ee 0%, #06b6d4 100%)', desc: 'Low tenure, recently joined' },
  'Steady Customer': { emoji: '💎', gradient: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)', desc: 'Standard retention, average engagement' },
};

export function PersonasPage() {
  const [personas, setPersonas] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getPersonas();
      setPersonas(data);
    } catch (err) {
      console.error('Failed to load personas:', err);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  if (loading && !personas.length) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p className="loading-text">Loading customer personas...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h2>Customer Personas</h2>
            <p>AI-driven customer segmentation based on churn prediction patterns</p>
          </div>
          <button className={`refresh-btn ${loading ? 'loading' : ''}`} onClick={loadData} id="refresh-personas">
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="personas-grid">
        {personas.map((persona, i) => {
          const config = PERSONA_CONFIG[persona._id] || { emoji: '👤', gradient: 'linear-gradient(135deg, #64748b 0%, #475569 100%)', desc: '' };
          return (
            <div key={i} className="persona-card animate-in">
              <div className="persona-card-header">
                <div className="persona-avatar" style={{ background: config.gradient }}>
                  {config.emoji}
                </div>
                <div>
                  <div className="persona-name">{persona._id}</div>
                  <div className="persona-count">{persona.count.toLocaleString()} customers · {config.desc}</div>
                </div>
              </div>
              <div className="persona-stats">
                <div className="persona-stat">
                  <div className="persona-stat-label">Avg Churn Prob</div>
                  <div className="persona-stat-value" style={{ color: persona.avgChurnProb > 0.5 ? '#f43f5e' : '#10b981' }}>
                    {(persona.avgChurnProb * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="persona-stat">
                  <div className="persona-stat-label">Avg Satisfaction</div>
                  <div className="persona-stat-value">{persona.avgSatisfaction?.toFixed(1)} / 5</div>
                </div>
                <div className="persona-stat">
                  <div className="persona-stat-label">Avg Tenure</div>
                  <div className="persona-stat-value">{persona.avgTenure?.toFixed(1)} mo</div>
                </div>
                <div className="persona-stat">
                  <div className="persona-stat-label">Avg Orders</div>
                  <div className="persona-stat-value">{persona.avgOrders?.toFixed(1)}</div>
                </div>
                <div className="persona-stat">
                  <div className="persona-stat-label">Avg Coupons</div>
                  <div className="persona-stat-value">{persona.avgCoupons?.toFixed(1)}</div>
                </div>
                <div className="persona-stat">
                  <div className="persona-stat-label">Complaint Rate</div>
                  <div className="persona-stat-value" style={{ color: persona.complaintRate > 0.3 ? '#f43f5e' : '#10b981' }}>
                    {(persona.complaintRate * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
