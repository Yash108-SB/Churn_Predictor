import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { OverviewPage } from './components/OverviewPage';
import { PersonasPage } from './components/PersonasPage';
import { CustomersPage } from './components/CustomersPage';
import { AtRiskPage } from './components/AtRiskPage';
import { ChatBot } from './components/ChatBot';
import './index.css';

function App() {
  const [activePage, setActivePage] = useState('overview');

  const renderPage = () => {
    switch (activePage) {
      case 'overview': return <OverviewPage />;
      case 'personas': return <PersonasPage />;
      case 'customers': return <CustomersPage />;
      case 'at-risk': return <AtRiskPage />;
      default: return <OverviewPage />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="main-content">
        {renderPage()}
      </main>
      <ChatBot />
    </div>
  );
}

export default App;
