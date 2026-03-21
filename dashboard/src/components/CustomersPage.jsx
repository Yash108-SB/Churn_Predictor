import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { CustomerDetailModal } from './CustomerDetailModal';
import { Search, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [churnFilter, setChurnFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const limit = 20;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getCustomers(page, limit, search, churnFilter);
      setCustomers(data.customers);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      console.error('Failed to load customers:', err);
    }
    setLoading(false);
  }, [page, search, churnFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSearch = (e) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleFilterChange = (e) => {
    setChurnFilter(e.target.value);
    setPage(1);
  };

  const getRiskBadge = (prob) => {
    if (prob >= 0.7) return <span className="badge high-risk">High Risk</span>;
    if (prob >= 0.4) return <span className="badge medium-risk">Medium</span>;
    return <span className="badge low-risk">Low</span>;
  };

  const getProbBar = (prob) => {
    const pct = (prob * 100).toFixed(0);
    const cls = prob >= 0.7 ? 'high' : prob >= 0.4 ? 'medium' : 'low';
    return (
      <div className="prob-bar-wrapper">
        <div className="prob-bar">
          <div className="prob-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <span style={{ fontSize: 12, color: '#94a3b8' }}>{pct}%</span>
      </div>
    );
  };

  const renderStars = (score) => {
    return (
      <div className="stars">
        {[1,2,3,4,5].map(s => (
          <span key={s} className={`star ${s <= score ? '' : 'empty'}`}>★</span>
        ))}
      </div>
    );
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h2>Customer Explorer</h2>
            <p>Browse and search all {total.toLocaleString()} customers with prediction data</p>
          </div>
          <button className={`refresh-btn ${loading ? 'loading' : ''}`} onClick={loadData} id="refresh-customers">
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="table-wrapper">
        <div className="table-header">
          <h3>All Customers</h3>
          <div className="table-controls">
            <div className="search-wrapper">
              <Search size={16} />
              <input
                id="customer-search"
                type="text"
                className="search-input"
                placeholder="Search by Customer ID..."
                value={search}
                onChange={handleSearch}
              />
            </div>
            <select id="churn-filter" className="filter-select" value={churnFilter} onChange={handleFilterChange}>
              <option value="">All Customers</option>
              <option value="1">Churned Only</option>
              <option value="0">Retained Only</option>
            </select>
          </div>
        </div>

        <div className="table-overflow">
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Gender</th>
                <th>City Tier</th>
                <th>Tenure</th>
                <th>Category</th>
                <th>Satisfaction</th>
                <th>Complaint</th>
                <th>Churn Status</th>
                <th>Churn Prob</th>
                <th>Risk Level</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c, i) => (
                <tr key={i} onClick={() => setSelectedCustomer(c)} style={{ cursor: 'pointer' }}>
                  <td style={{ fontWeight: 600, color: '#a5b4fc' }}>{c.CustomerID}</td>
                  <td>{c.Gender}</td>
                  <td>Tier {c.CityTier}</td>
                  <td>{c.Tenure ? `${parseFloat(c.Tenure).toFixed(0)} mo` : '—'}</td>
                  <td>{c.PreferedOrderCat}</td>
                  <td>{renderStars(c.SatisfactionScore)}</td>
                  <td>
                    {c.Complain === 1
                      ? <span className="badge churned">Yes</span>
                      : <span className="badge retained">No</span>
                    }
                  </td>
                  <td>
                    {c.PredictedChurn === 1
                      ? <span className="badge churned">Churned</span>
                      : <span className="badge retained">Retained</span>
                    }
                  </td>
                  <td>{getProbBar(c.ChurnProbability)}</td>
                  <td>{getRiskBadge(c.ChurnProbability)}</td>
                </tr>
              ))}
              {customers.length === 0 && (
                <tr>
                  <td colSpan={10}>
                    <div className="empty-state">No customers found</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <div className="pagination-info">
            Showing {((page - 1) * limit) + 1}–{Math.min(page * limit, total)} of {total.toLocaleString()}
          </div>
          <div className="pagination-buttons">
            <button
              className="pagination-btn"
              disabled={page <= 1}
              onClick={() => setPage(p => p - 1)}
              id="prev-page"
            >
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
            <button
              className="pagination-btn"
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
              id="next-page"
            >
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
