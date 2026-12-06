import { useCallback, useEffect, useState } from 'react';
import { getEngine } from './engine';
import { AtsifySplashLoader } from './components/AtsifySplashLoader';
import { BrankasTab } from './components/BrankasTab';
import { TandaTanganTab } from './components/TandaTanganTab';
import { KonversiTab } from './components/KonversiTab';
import { listSignatures, type SignatureItem } from './vault/store';

type TabId = 'ttd' | 'brankas' | 'konversi';

const TAB_TITLES: Record<TabId, string> = {
  ttd: 'Tanda Tangan',
  brankas: 'Brankas TTD',
  konversi: 'Konversi Berkas',
};

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('ttd');
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const refreshSignatures = useCallback(async () => {
    const list = await listSignatures();
    setSignatures(list);
  }, []);

  useEffect(() => {
    Promise.all([
      refreshSignatures(),
      getEngine().engineVersion().catch(() => ''),
    ]).finally(() => {
      setEngineReady(true);
    });
  }, [refreshSignatures]);

  return (
    <>
      {showSplash && (
        <AtsifySplashLoader
          engineReady={engineReady}
          onDone={() => setShowSplash(false)}
        />
      )}

      <div className={`app-shell ${!showSplash ? 'app-shell--ready' : ''}`}>
        <header className="topbar">
          <div className="topbar__brand">
            <img src="/brand/atsify-horizontal-color.svg" alt="Atsify" className="topbar__logo" />
            <span className="topbar__section-mobile">{TAB_TITLES[activeTab]}</span>
          </div>

          <nav className="topbar__nav" aria-label="Menu utama">
            <button
              type="button"
              className={`para-tab ${activeTab === 'ttd' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('ttd')}
            >
              Tanda Tangan
            </button>
            <button
              type="button"
              className={`para-tab ${activeTab === 'brankas' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('brankas')}
            >
              Brankas ({signatures.length})
            </button>
            <button
              type="button"
              className={`para-tab ${activeTab === 'konversi' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('konversi')}
            >
              Konversi
            </button>
          </nav>
        </header>

        <main>
          <div key={activeTab} className="tab-stage-anim">
            {activeTab === 'ttd' && (
              <TandaTanganTab signatures={signatures} onRefresh={refreshSignatures} />
            )}
            {activeTab === 'brankas' && (
              <BrankasTab signatures={signatures} onRefresh={refreshSignatures} />
            )}
            {activeTab === 'konversi' && <KonversiTab />}
          </div>
        </main>

        <nav className="mobile-bottom-nav" aria-label="Navigasi seluler">
          <button
            type="button"
            className={`para-tab ${activeTab === 'ttd' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('ttd')}
          >
            Tanda Tangan
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'brankas' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('brankas')}
          >
            Brankas ({signatures.length})
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'konversi' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('konversi')}
          >
            Konversi
          </button>
        </nav>
      </div>
    </>
  );
}

export default App;
