import { useCallback, useEffect, useMemo, useState } from 'react';
import { getEngine } from './engine';
import { AtsifySplashLoader } from './components/AtsifySplashLoader';
import { BrankasTab } from './components/BrankasTab';
import { TandaTanganTab } from './components/TandaTanganTab';
import { KonversiTab } from './components/KonversiTab';
import { RiwayatTab } from './components/RiwayatTab';
import { BantuanTab } from './components/BantuanTab';
import {
  listActivityHistory,
  listSignatures,
  listWorkspaceDocs,
  requestPersistentStorage,
  type ActivityItem,
  type SignatureItem,
  type WorkspaceDoc,
} from './vault/store';

type TabId = 'ttd' | 'brankas' | 'konversi' | 'riwayat' | 'bantuan';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('ttd');
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [workspaceDocs, setWorkspaceDocs] = useState<WorkspaceDoc[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [history, setHistory] = useState<ActivityItem[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const refreshSignatures = useCallback(async () => {
    const list = await listSignatures();
    setSignatures(list);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const [docs, acts] = await Promise.all([listWorkspaceDocs(), listActivityHistory()]);
    setWorkspaceDocs(docs);
    setHistory(acts);
    setActiveDocId((prev) => {
      if (prev && docs.some((d) => d.id === prev)) return prev;
      return docs[0]?.id ?? null;
    });
  }, []);

  const refreshHistory = useCallback(async () => {
    const acts = await listActivityHistory();
    setHistory(acts);
  }, []);

  useEffect(() => {
    void requestPersistentStorage();
    Promise.all([
      refreshSignatures(),
      refreshWorkspace(),
      getEngine().engineVersion().catch(() => ''),
    ]).finally(() => {
      setEngineReady(true);
    });
  }, [refreshSignatures, refreshWorkspace]);

  const existingDocIds = useMemo(
    () => new Set(workspaceDocs.map((d) => d.id)),
    [workspaceDocs],
  );

  function handleOpenWorkspaceDocFromHistory(docId: string) {
    if (existingDocIds.has(docId)) {
      setActiveDocId(docId);
      setActiveTab('ttd');
    }
  }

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
            <img src={`${import.meta.env.BASE_URL}brand/atsify-horizontal-color.svg`} alt="Atsify" className="topbar__logo" />
            <button
              type="button"
              className={`para-tab para-tab--sm topbar__help-mobile ${activeTab === 'bantuan' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('bantuan')}
            >
              Bantuan
            </button>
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
            <button
              type="button"
              className={`para-tab ${activeTab === 'riwayat' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('riwayat')}
            >
              Riwayat ({history.length})
            </button>
            <button
              type="button"
              className={`para-tab ${activeTab === 'bantuan' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('bantuan')}
            >
              Bantuan
            </button>
          </nav>
        </header>

        <main>
          <div key={activeTab} className="tab-stage-anim">
            {activeTab === 'ttd' && (
              <TandaTanganTab
                signatures={signatures}
                workspaceDocs={workspaceDocs}
                activeDocId={activeDocId}
                onSelectDoc={setActiveDocId}
                onRefreshSignatures={refreshSignatures}
                onWorkspaceChanged={refreshWorkspace}
              />
            )}
            {activeTab === 'brankas' && (
              <BrankasTab signatures={signatures} onRefresh={refreshSignatures} />
            )}
            {activeTab === 'konversi' && <KonversiTab onHistoryChanged={refreshHistory} />}
            {activeTab === 'riwayat' && (
              <RiwayatTab
                history={history}
                existingDocIds={existingDocIds}
                onRefresh={refreshHistory}
                onOpenWorkspaceDoc={handleOpenWorkspaceDocFromHistory}
              />
            )}
            {activeTab === 'bantuan' && <BantuanTab />}
          </div>
        </main>

        <nav className="mobile-bottom-nav mobile-bottom-nav--4" aria-label="Navigasi seluler">
          <button
            type="button"
            className={`para-tab ${activeTab === 'ttd' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('ttd')}
          >
            E-Sign
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'brankas' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('brankas')}
          >
            Brankas
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'konversi' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('konversi')}
          >
            Konversi
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'riwayat' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('riwayat')}
          >
            Riwayat
          </button>
        </nav>
      </div>
    </>
  );
}

export default App;
