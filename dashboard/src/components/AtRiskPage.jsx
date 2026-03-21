import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { CustomerDetailModal } from './CustomerDetailModal';
import { RefreshCw, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';

export function AtRiskPage() {
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const limit = 20;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAtRiskCustomers(page, limit);
      setCustomers(data.customers);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      console.error('Failed to load at-risk customers:', err);
    }
    setLoading(false);
  }, [page]);

  useEffect(() => { loadData(); }, [loadData]);

  const getProbBar = (prob) => {
    const pct = (prob * 100).toFixed(0);
    const cls = prob >= 0.7 ? 'high' : prob >= 0.4 ? 'medium' : 'low';
    return (
      <div className="prob-bar-wrapper">
        <div className="prob-bar">
          <div className={`prob-bar-fill ${cls}`} style={{ width: `${pct}%` }} />
        </div>
        <span style={{ fontSize: 12, color: '#94a3b8' }}>{pct}%</span>
      </div>
    );
  };

  if (loading && !customers.length) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p className="loading-text">Loading at-risk customers...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h2>⚠️ At-Risk Customers</h2>
            <p>{total.toLocaleString()} customers predicted to churn — sorted by highest probability</p>
          </div>
          <button className={`refresh-btn ${loading ? 'loading' : ''}`} onClick={loadData} id="refresh-at-risk">
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="table-wrapper">
        <div className="table-header">
          <h3><AlertTriangle size={16} style={{ color: '#f43f5e' }} /> At-Risk Customer List</h3>
        </div>

        <div className="table-overflow">
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Churn Prob</th>
                <th>Gender</th>
                <th>City Tier</th>
                <th>Tenure</th>
                <th>Category</th>
                <th>Satisfaction</th>
                <th>Complaint</th>
                <th>Payment</th>
                <th>Cashback</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c, i) => (
                <tr key={i} onClick={() => setSelectedCustomer(c)} style={{ cursor: 'pointer' }}>
                  <td style={{ fontWeight: 600, color: '#fca5a5' }}>{c.CustomerID}</td>
                  <td>{getProbBar(c.ChurnProbability)}</td>
                  <td>{c.Gender}</td>
                  <td>Tier {c.CityTier}</td>
                  <td>{c.Tenure ? `${parseFloat(c.Tenure).toFixed(0)} mo` : '—'}</td>
                  <td>{c.PreferedOrderCat}</td>
                  <td>
                    <div className="stars" style={{ fontSize: 12 }}>
                      {[1,2,3,4,5].map(s => (
                        <span key={s} className={`star ${s <= c.SatisfactionScore ? '' : 'empty'}`}>★</span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {c.Complain === 1
                      ? <span className="badge churned">Yes</span>
                      : <span className="badge retained">No</span>
                    }
                  </td>
                  <td>{c.PreferredPaymentMode}</td>
                  <td>₹{parseFloat(c.CashbackAmount)?.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <div className="pagination-info">
            Showing {((page - 1) * limit) + 1}–{Math.min(page * limit, total)} of {total.toLocaleString()}
          </div>
          <div className="pagination-buttons">
            <button className="pagination-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)} id="at-risk-prev">
              <ChevronLeft size={14} /> Prev
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const start = Math.max(1, Math.min(page - 2, totalPages - 4));
              const pageNum = start + i;
              if (pageNum > totalPages) return null;
              return (
                <button
                  key={pageNum}
                  className={`pagination-btn ${pageNum === page ? 'active' : ''}`}
                  onClick={() => setPage(pageNum)}
                >
                  {pageNum}
                </button>
              );
            })}
            <button className="pagination-btn" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} id="at-risk-next">
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {selectedCustomer && (
        <CustomerDetailModal
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </div>
  );
}
