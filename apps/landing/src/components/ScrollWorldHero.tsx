import { useEffect, useRef } from 'react';
import { mountScrollWorld } from '../scroll/scrub-engine.js';

export function ScrollWorldHero() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = '';

    mountScrollWorld(host, {
      brand: { name: 'Atsify', href: '#top' },
      diveScroll: 1.35,
      connScroll: 0.7,
      crossfade: 0.12,
      hint: 'Gulir ke bawah',
      nav: true,
      atmosphere: false,
      cta: { label: 'Unduh v1.0', href: '#unduh' },
      sections: [
        {
          id: 'ringkas',
          label: 'Ringkas',
          still: '/videos/still-01.png',
          clip: '/videos/flight-01.mp4',
          accent: '#D94F2A',
          linger: 0.35,
          eyebrow: 'Atsify',
          title: 'Tanda Tangan dan Konversi Berkas dalam Satu Ruang Kerja.',
          body: 'Buka dokumen, atur letak tanda tangan dengan presisi, dan ubah format berkas langsung di perangkat Anda tanpa langkah berbelit.',
          tags: ['Tanda Tangan Digital', 'Hapus Latar Otomatis', 'Konversi Berkas'],
        },
        {
          id: 'esign',
          label: 'E-Sign',
          still: '/videos/still-02.png',
          clip: '/videos/flight-02.mp4',
          accent: '#E6833A',
          linger: 0.4,
          eyebrow: 'Penandatanganan Presisi',
          title: 'Atur Posisi Tanda Tangan di Setiap Halaman.',
          body: 'Ambil tanda tangan dari foto kertas atau berkas PDF dengan pembersihan latar otomatis, tinjau tiap halaman sebelum menyimpan, dan jaga kerapian dokumen.',
          tags: ['Pratinjau Penuh', 'Ekstraksi TTD', 'Brankas Pribadi'],
        },
        {
          id: 'konversi',
          label: 'Konversi',
          still: '/videos/still-03.png',
          clip: '/videos/flight-03.mp4',
          accent: '#D94F2A',
          linger: 0.35,
          eyebrow: 'Lintas Perangkat',
          title: 'Konsisten di Desktop, Seluler, dan Web.',
          body: 'Ubah format dokumen kantor, gambar, data teks, hingga arsip dalam satu antarmuka yang bersih dan cepat.',
          tags: ['Windows', 'Android', 'Web'],
          cta: {
            primary: { label: 'Unduh untuk Windows', href: '#unduh' },
            secondary: { label: 'Tonton Video Produk', href: '#video-demo' },
          },
        },
      ],
      connectors: [null, null],
    });

    function onScroll() {
      const track = host?.querySelector('.sw-track') as HTMLElement | null;
      if (!track) return;
      const trackBottom = track.offsetTop + track.offsetHeight - window.innerHeight * 0.45;
      document.body.classList.toggle('landing-past-world', window.scrollY > trackBottom);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.body.classList.remove('landing-past-world');
    };
  }, []);

  return <div id="top" ref={hostRef} />;
}
