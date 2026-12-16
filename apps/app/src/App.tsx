import { useCallback, useEffect, useMemo, useState } from 'react';
import { getEngine } from './engine';
import { AlatPdfTab, type PdfToolMode } from './components/AlatPdfTab';
import { AtsifySplashLoader } from './components/AtsifySplashLoader';
import { BrankasTab } from './components/BrankasTab';
import { KompresTab } from './components/KompresTab';
import { TandaTanganTab } from './components/TandaTanganTab';
import { KonversiTab } from './components/KonversiTab';
import { RiwayatTab } from './components/RiwayatTab';
import { BantuanTab } from './components/BantuanTab';
import { subscribeIncomingLaunches, type IncomingLaunchBatch } from './platform/launchReceiver';
import { loadAnyDocumentForSigning } from './utils/docLoader';
import {
  addActivityRecord,
  listActivityHistory,
  listSignatures,
  listWorkspaceDocs,
  requestPersistentStorage,
  saveWorkspaceDoc,
  type ActivityItem,
  type SignatureItem,
  type WorkspaceDoc,
} from './vault/store';

type TabId = 'ttd' | 'alat-pdf' | 'kompres' | 'konversi' | 'brankas' | 'riwayat' | 'bantuan';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('ttd');
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [workspaceDocs, setWorkspaceDocs] = useState<WorkspaceDoc[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [history, setHistory] = useState<ActivityItem[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const [pendingConvertFiles, setPendingConvertFiles] = useState<File[] | null>(null);
  const [pendingCompressFiles, setPendingCompressFiles] = useState<File[] | null>(null);
  const [pdfToolMode, setPdfToolMode] = useState<PdfToolMode>('merge');
  const [pendingPdfToolFile, setPendingPdfToolFile] = useState<File | null>(null);
  const [openChoiceFiles, setOpenChoiceFiles] = useState<File[] | null>(null);
  const [importingExternal, setImportingExternal] = useState(false);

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

  const importExternalFilesToESign = useCallback(
    async (files: File[]) => {
      if (files.length === 0) {
        setActiveTab('ttd');
        return;
      }
      setImportingExternal(true);
      let firstCreatedId: string | null = null;
      try {
        for (const file of files) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const loaded = await loadAnyDocumentForSigning(file.name, bytes);
          const signCopy = new Uint8Array(loaded.signableBytes.byteLength);
          signCopy.set(loaded.signableBytes);

          const newDoc: WorkspaceDoc = {
            id: `doc-${crypto.randomUUID()}`,
            name: loaded.docName,
            sourceFormat: loaded.sourceFormat.toUpperCase(),
            signableKind: loaded.signableKind,
            signableBytes: new Blob([signCopy], {
              type: loaded.signableKind === 'pdf' ? 'application/pdf' : 'image/png',
            }),
            pageCount: loaded.pages.length,
            fileSize: bytes.byteLength,
            status: 'waiting',
            placements: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };

          await saveWorkspaceDoc(newDoc);
          await addActivityRecord({
            type: 'opened',
            docName: loaded.docName,
            sourceFormat: loaded.sourceFormat,
            fileSize: bytes.byteLength,
            pageCount: loaded.pages.length,
            workspaceDocId: newDoc.id,
          });

          if (!firstCreatedId) {
            firstCreatedId = newDoc.id;
          }
        }
        await refreshWorkspace();
        if (firstCreatedId) {
          setActiveDocId(firstCreatedId);
        }
        setActiveTab('ttd');
      } catch {
        setPendingConvertFiles(files);
        setActiveTab('konversi');
      } finally {
        setImportingExternal(false);
      }
    },
    [refreshWorkspace],
  );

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

  useEffect(() => {
    if (!engineReady) return;
    const unsubscribe = subscribeIncomingLaunches(async (batch: IncomingLaunchBatch) => {
      if (batch.mode === 'esign') {
        await importExternalFilesToESign(batch.files);
      } else if (batch.mode === 'convert') {
        if (batch.files.length > 0) {
          setPendingConvertFiles(batch.files);
        }
        setActiveTab('konversi');
      } else if (batch.files.length > 0) {
        setOpenChoiceFiles(batch.files);
      }
    });
    return unsubscribe;
  }, [engineReady, importExternalFilesToESign]);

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

  function handleNavigateStudioTab(
    tab: 'alat-pdf' | 'kompres' | 'brankas' | 'konversi' | 'riwayat' | 'bantuan',
    mode?: PdfToolMode,
    docFile?: File,
  ) {
    if (tab === 'alat-pdf') {
      if (mode) setPdfToolMode(mode);
      if (docFile) setPendingPdfToolFile(docFile);
    }
    if (tab === 'kompres' && docFile) {
      setPendingCompressFiles([docFile]);
    }
    setActiveTab(tab);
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
            <div className="topbar__mobile-actions">
              <button
                type="button"
                className={`para-tab para-tab--sm topbar__help-mobile ${activeTab === 'riwayat' ? 'para-tab--active' : ''}`}
                onClick={() => setActiveTab('riwayat')}
              >
                Riwayat
              </button>
              <button
                type="button"
                className={`para-tab para-tab--sm topbar__help-mobile ${activeTab === 'bantuan' ? 'para-tab--active' : ''}`}
                onClick={() => setActiveTab('bantuan')}
              >
                Bantuan
              </button>
            </div>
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
              className={`para-tab ${activeTab === 'alat-pdf' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('alat-pdf')}
            >
              Alat PDF
            </button>
            <button
              type="button"
              className={`para-tab ${activeTab === 'kompres' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('kompres')}
            >
              Kompres File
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
              className={`para-tab ${activeTab === 'brankas' ? 'para-tab--active' : ''}`}
              onClick={() => setActiveTab('brankas')}
            >
              Brankas ({signatures.length})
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

        <main className="app-main">
          <div key={activeTab} className="tab-stage-anim">
            {activeTab === 'ttd' && (
              <TandaTanganTab
                signatures={signatures}
                workspaceDocs={workspaceDocs}
                history={history}
                activeDocId={activeDocId}
                onSelectDoc={setActiveDocId}
                onRefreshSignatures={refreshSignatures}
                onWorkspaceChanged={refreshWorkspace}
                onNavigateTab={handleNavigateStudioTab}
              />
            )}
            {activeTab === 'alat-pdf' && (
              <AlatPdfTab
                initialMode={pdfToolMode}
                initialPdfFile={pendingPdfToolFile}
                onInitialConsumed={() => setPendingPdfToolFile(null)}
                onSendToESign={async (file) => {
                  await importExternalFilesToESign([file]);
                }}
                onHistoryChanged={refreshHistory}
              />
            )}
            {activeTab === 'kompres' && (
              <KompresTab
                incomingFiles={pendingCompressFiles}
                onIncomingConsumed={() => setPendingCompressFiles(null)}
                onSendPdfToESign={async (file) => {
                  await importExternalFilesToESign([file]);
                }}
                onHistoryChanged={refreshHistory}
              />
            )}
            {activeTab === 'brankas' && (
              <BrankasTab signatures={signatures} onRefresh={refreshSignatures} />
            )}
            {activeTab === 'konversi' && (
              <KonversiTab
                onHistoryChanged={refreshHistory}
                incomingFiles={pendingConvertFiles}
                onIncomingConsumed={() => setPendingConvertFiles(null)}
              />
            )}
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

        <footer className="studio-footer studio-desktop-extra">
          <div className="studio-footer__left">
            <strong>Atsify v1.2</strong>
            <span>·</span>
            <span>E-Sign, Alat PDF, Kompres File &amp; Konversi Berkas</span>
            <span>·</span>
            <span>Apache-2.0</span>
          </div>
          <div className="studio-footer__right">
            <span>Antrean: {workspaceDocs.length} berkas</span>
            <span>·</span>
            <span>Brankas TTD: {signatures.length} item</span>
            <span>·</span>
            <span>Riwayat: {history.length} catatan</span>
          </div>
        </footer>

        <nav className="mobile-bottom-nav mobile-bottom-nav--5" aria-label="Navigasi seluler">
          <button
            type="button"
            className={`para-tab ${activeTab === 'ttd' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('ttd')}
          >
            E-Sign
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'alat-pdf' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('alat-pdf')}
          >
            PDF
          </button>
          <button
            type="button"
            className={`para-tab ${activeTab === 'kompres' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('kompres')}
          >
            Kompres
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
            className={`para-tab ${activeTab === 'brankas' ? 'para-tab--active' : ''}`}
            onClick={() => setActiveTab('brankas')}
          >
            Brankas
          </button>
        </nav>
      </div>

      {openChoiceFiles && openChoiceFiles.length > 0 && (
        <div
          className="preview-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Buka berkas dengan Atsify"
          onClick={() => {
            if (!importingExternal) setOpenChoiceFiles(null);
          }}
        >
          <div
            className="preview-modal"
            style={{ width: 'min(540px, 100%)', padding: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Buka dengan Atsify</h3>
              <button
                type="button"
                className="para-btn para-btn--secondary para-btn--sm"
                disabled={importingExternal}
                onClick={() => setOpenChoiceFiles(null)}
              >
                Tutup
              </button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Pilih tindakan untuk berkas yang baru dibuka:
            </p>
            <div
              style={{
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                padding: '10px 12px',
                marginBottom: 16,
                maxHeight: 110,
                overflowY: 'auto',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {openChoiceFiles.map((f, i) => (
                <div key={`${f.name}-${i}`} style={{ wordBreak: 'break-word' }}>
                  {f.name}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="para-btn"
                disabled={importingExternal}
                onClick={async () => {
                  const files = openChoiceFiles;
                  setOpenChoiceFiles(null);
                  await importExternalFilesToESign(files);
                }}
              >
                {importingExternal ? 'Memuat...' : 'E-Sign Dokumen'}
              </button>
              <button
                type="button"
                className="para-btn para-btn--warm"
                disabled={importingExternal}
                onClick={() => {
                  const files = openChoiceFiles;
                  setOpenChoiceFiles(null);
                  setPendingCompressFiles(files);
                  setActiveTab('kompres');
                }}
              >
                Kompres File
              </button>
              <button
                type="button"
                className="para-btn para-btn--secondary"
                disabled={importingExternal}
                onClick={() => {
                  const files = openChoiceFiles;
                  setOpenChoiceFiles(null);
                  setPendingConvertFiles(files);
                  setActiveTab('konversi');
                }}
              >
                Convert File
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
