import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { KPICards } from './KPICards';
import { ChurnByCategoryChart } from './charts/ChurnByCategoryChart';
import { ChurnByCityChart } from './charts/ChurnByCityChart';
import { ChurnByPaymentChart } from './charts/ChurnByPaymentChart';
import { SatisfactionChart } from './charts/SatisfactionChart';
import { TenureChart } from './charts/TenureChart';
import { ProbabilityChart } from './charts/ProbabilityChart';
import { ComplaintImpactChart } from './charts/ComplaintImpactChart';
import { CashbackChurnChart } from './charts/CashbackChurnChart';
import { ChurnByGenderChart } from './charts/ChurnByGenderChart';
import { RefreshCw } from 'lucide-react';

export function OverviewPage() {
  const [kpis, setKpis] = useState(null);
  const [churnByCategory, setChurnByCategory] = useState([]);
  const [churnByCity, setChurnByCity] = useState([]);
  const [churnByPayment, setChurnByPayment] = useState([]);
  const [satisfaction, setSatisfaction] = useState([]);
  const [tenure, setTenure] = useState([]);
  const [probability, setProbability] = useState([]);
  const [complaintImpact, setComplaintImpact] = useState([]);
  const [cashbackChurn, setCashbackChurn] = useState([]);
  const [churnByGender, setChurnByGender] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        kpiData, catData, cityData, payData,
        satData, tenData, probData, compData, cashData, genData
      ] = await Promise.all([
        api.getKPIs(),
        api.getChurnByCategory(),
        api.getChurnByCity(),
        api.getChurnByPayment(),
        api.getSatisfactionDistribution(),
        api.getTenureDistribution(),
        api.getProbabilityDistribution(),
        api.getComplaintImpact(),
        api.getCashbackChurn(),
        api.getChurnByGender(),
      ]);
      setKpis(kpiData);
      setChurnByCategory(catData);
      setChurnByCity(cityData);
      setChurnByPayment(payData);
      setSatisfaction(satData);
      setTenure(tenData);
      setProbability(probData);
      setComplaintImpact(compData);
      setCashbackChurn(cashData);
      setChurnByGender(genData);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  if (loading && !kpis) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p className="loading-text">Loading dashboard data...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="glow-bg" />
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h2>Churn Analytics Overview</h2>
            <p>Real-time customer churn intelligence from your MongoDB pipeline</p>
          </div>
          <button className={`refresh-btn ${loading ? 'loading' : ''}`} onClick={loadData} id="refresh-dashboard">
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {kpis && <KPICards kpis={kpis} />}

      <div className="charts-grid">
        <ChurnByCategoryChart data={churnByCategory} />
        <ChurnByCityChart data={churnByCity} />
      </div>

      <div className="charts-grid">
        <ProbabilityChart data={probability} />
        <ComplaintImpactChart data={complaintImpact} />
      </div>

      <div className="charts-grid">
        <ChurnByPaymentChart data={churnByPayment} />
        <ChurnByGenderChart data={churnByGender} />
      </div>

      <div className="charts-grid">
        <SatisfactionChart data={satisfaction} />
        <TenureChart data={tenure} />
      </div>

      <div className="charts-grid">
        <CashbackChurnChart data={cashbackChurn} />
      </div>
    </div>
  );
}
