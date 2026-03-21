import { X } from 'lucide-react';

export function CustomerDetailModal({ customer, onClose }) {
  if (!customer) return null;

  const c = customer;
  const prob = c.ChurnProbability;
  const riskColor = prob >= 0.7 ? '#f43f5e' : prob >= 0.4 ? '#f59e0b' : '#10b981';
  const riskLabel = prob >= 0.7 ? 'High Risk' : prob >= 0.4 ? 'Medium Risk' : 'Low Risk';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Customer #{c.CustomerID}</h3>
          <button className="modal-close" onClick={onClose} id="close-modal">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          {/* Risk Banner */}
          <div className="detail-item full-width" style={{ background: `${riskColor}15`, marginBottom: 16, borderLeft: `3px solid ${riskColor}` }}>
            <div className="detail-label">Prediction Result</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="detail-value" style={{ color: riskColor }}>
                {c.PredictedChurn === 1 ? 'Will Churn' : 'Retained'}
              </span>
              <span className="badge" style={{ background: `${riskColor}20`, color: riskColor }}>
                {riskLabel} · {(prob * 100).toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <div className="detail-label">Gender</div>
              <div className="detail-value">{c.Gender || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Marital Status</div>
              <div className="detail-value">{c.MaritalStatus || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">City Tier</div>
              <div className="detail-value">Tier {c.CityTier}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Tenure</div>
              <div className="detail-value">{c.Tenure ? `${parseFloat(c.Tenure).toFixed(0)} months` : '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Preferred Category</div>
              <div className="detail-value">{c.PreferedOrderCat || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Payment Mode</div>
              <div className="detail-value">{c.PreferredPaymentMode || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Login Device</div>
              <div className="detail-value">{c.PreferredLoginDevice || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Satisfaction Score</div>
              <div className="detail-value">
                <div className="stars">
                  {[1,2,3,4,5].map(s => (
                    <span key={s} className={`star ${s <= c.SatisfactionScore ? '' : 'empty'}`}>★</span>
                  ))}
                </div>
              </div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Order Count</div>
              <div className="detail-value">{c.OrderCount ?? '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Coupons Used</div>
              <div className="detail-value">{c.CouponUsed ?? '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Cashback</div>
              <div className="detail-value">₹{parseFloat(c.CashbackAmount)?.toLocaleString() || '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Warehouse Distance</div>
              <div className="detail-value">{c.WarehouseToHome ? `${parseFloat(c.WarehouseToHome).toFixed(0)} km` : '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Days Since Last Order</div>
              <div className="detail-value">{c.DaySinceLastOrder ?? '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Complained</div>
              <div className="detail-value">
                {c.Complain === 1
                  ? <span style={{ color: '#f43f5e' }}>Yes ⚠️</span>
                  : <span style={{ color: '#10b981' }}>No ✓</span>
                }
              </div>
            </div>
            <div className="detail-item">
              <div className="detail-label"># Addresses</div>
              <div className="detail-value">{c.NumberOfAddress ?? '—'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label"># Devices Registered</div>
              <div className="detail-value">{c.NumberOfDeviceRegistered ?? '—'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
