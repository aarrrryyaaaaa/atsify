import React from 'react';
import { PALETTE, poly } from '../animations';
import { CalligraphicSignature } from '../brandPaths';

interface RealContractSheetProps {
  pageNumber?: number;
  signed?: boolean;
  sigProgress?: number;
  compact?: boolean;
}

export const RealContractSheet: React.FC<RealContractSheetProps> = ({
  pageNumber = 1,
  signed = false,
  sigProgress = 0,
  compact = false,
}) => {
  const isPageTwo = pageNumber === 2;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: '#FFFFFF',
        border: `1.5px solid ${PALETTE.borderStrong}`,
        padding: compact ? '22px 26px' : '28px 34px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        color: PALETTE.umber,
        position: 'relative',
      }}
    >
      {/* Letterhead */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            paddingBottom: 14,
            borderBottom: `2px solid ${PALETTE.umber}`,
          }}
        >
          <div>
            <div style={{ fontSize: compact ? 10 : 11, fontWeight: 700, letterSpacing: '0.08em', color: PALETTE.vermilion }}>
              PT NUSANTARA KARYA MANDIRI
            </div>
            <div
              style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontWeight: 700,
                fontSize: compact ? 16 : 19,
                marginTop: 4,
              }}
            >
              {isPageTwo ? 'HALAMAN PENGESAHAN & LAMPIRAN' : 'PERJANJIAN KERJASAMA LAYANAN'}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", fontSize: 10.5, color: PALETTE.sienna }}>
            <div>NO. 042/PKS/XII/2026</div>
            <div>HALAMAN {pageNumber} DARI 2</div>
          </div>
        </div>

        {/* Real Indonesian contract body copy — zero placeholder skeleton bars */}
        <div style={{ marginTop: 16, fontSize: compact ? 11.5 : 12.5, lineHeight: 1.58, color: PALETTE.umber }}>
          {!isPageTwo ? (
            <>
              <p style={{ margin: '0 0 10px' }}>
                Pada hari ini, Minggu tanggal <strong>6 Desember 2026</strong>, bertempat di Jakarta, para pihak yang bertanda tangan di bawah ini sepakat mengadakan perjanjian kerja sama sebagai berikut:
              </p>
              <div style={{ marginBottom: 8, fontWeight: 700, fontSize: compact ? 11.5 : 12.5 }}>
                PASAL 1 · RUANG LINGKUP PEKERJAAN
              </div>
              <p style={{ margin: '0 0 10px', color: PALETTE.sienna }}>
                Pihak Pertama menyerahkan hak pelaksanaan administrasi serta verifikasi dokumen kontrak secara digital kepada Pihak Kedua sesuai jadwal dan standar mutu yang disepakati bersama.
              </p>
              <div style={{ marginBottom: 8, fontWeight: 700, fontSize: compact ? 11.5 : 12.5 }}>
                PASAL 2 · KERAHASIAAN DOKUMEN
              </div>
              <p style={{ margin: '0 0 10px', color: PALETTE.sienna }}>
                Seluruh salinan perjanjian beserta tanda tangan resmi masing-masing pihak wajib dijaga kerahasiaannya dan hanya digunakan untuk kepentingan pelaksanaan kerja sama ini.
              </p>
            </>
          ) : (
            <>
              <div style={{ marginBottom: 8, fontWeight: 700, fontSize: compact ? 11.5 : 12.5 }}>
                PASAL 3 · PENGESAHAN ELEKTRONIK
              </div>
              <p style={{ margin: '0 0 12px', color: PALETTE.sienna }}>
                Demikian perjanjian ini dibuat dalam bentuk dokumen resmi yang sah dan mengikat kedua belah pihak sejak tanggal ditandatangani sebagaimana tercantum di bawah ini.
              </p>
              <div style={{ padding: '10px 14px', background: PALETTE.canvas, border: `1px solid ${PALETTE.hairline}`, fontSize: 11.5, color: PALETTE.umber }}>
                Lokasi Penandatanganan: Jakarta · Status Berkas: Siap Disahkan
              </div>
            </>
          )}
        </div>
      </div>

      {/* Formal two-column signature footer */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 24,
          paddingTop: 14,
          borderTop: `1px solid ${PALETTE.hairline}`,
        }}
      >
        <div style={{ position: 'relative' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: PALETTE.sienna }}>PIHAK PERTAMA</div>
          <div style={{ height: compact ? 64 : 76, display: 'flex', alignItems: 'center', position: 'relative' }}>
            {signed && (
              <div
                style={{
                  transform: `scale(${0.92 + sigProgress * 0.08})`,
                  opacity: Math.min(1, sigProgress * 1.4),
                  border: sigProgress > 0.1 && sigProgress < 0.88 ? `1.5px solid ${PALETTE.vermilion}` : 'none',
                  background: sigProgress > 0.1 && sigProgress < 0.88 ? 'rgba(252,232,221,0.45)' : 'transparent',
                  padding: '2px 8px',
                }}
              >
                <CalligraphicSignature
                  width={compact ? 148 : 172}
                  height={compact ? 52 : 62}
                  color={PALETTE.umber}
                />
              </div>
            )}
          </div>
          <div style={{ borderTop: `1.5px solid ${PALETTE.umber}`, paddingTop: 4, fontSize: 11, fontWeight: 700 }}>
            Direktur Operasional
          </div>
        </div>

        <div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: PALETTE.sienna }}>PIHAK KEDUA</div>
          <div style={{ height: compact ? 64 : 76, display: 'flex', alignItems: 'center' }}>
            {signed && sigProgress > 0.78 && (
              <div
                style={{
                  padding: '5px 14px',
                  background: PALETTE.vermilion,
                  color: PALETTE.onAccent,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 10,
                  fontWeight: 700,
                  clipPath: poly(7),
                  opacity: Math.min(1, (sigProgress - 0.78) * 4.5),
                }}
              >
                TERVERIFIKASI
              </div>
            )}
          </div>
          <div style={{ borderTop: `1.5px solid ${PALETTE.hairline}`, paddingTop: 4, fontSize: 11, color: PALETTE.sienna }}>
            Perwakilan Mitra
          </div>
        </div>
      </div>
    </div>
  );
};
