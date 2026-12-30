import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Calendar, Play, Pause, Compass, Radio, X, Crosshair } from 'lucide-react';
import CyberMap from './components/CyberMap';
import YearPickerModal from './components/YearPickerModal';
import StoryCard from './components/StoryCard';

function formatVisitDate(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function App() {
  const [indexData, setIndexData] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);
  const [yearData, setYearData] = useState(null);
  const [loadingYear, setLoadingYear] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(true);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [freeExplore, setFreeExplore] = useState(false);
  const [queriedCity, setQueriedCity] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);

  // Load index.json on startup (bypass browser cache so regenerated JSON loads immediately)
  useEffect(() => {
    const bust = Date.now();
    fetch(`/data/index.json?t=${bust}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setIndexData(data);
        // Preload latest year in background so map has glowing arcs behind picker
        const latest = data.years?.[0]?.year;
        if (latest) {
          fetch(`/data/years/${latest}.json?v=${encodeURIComponent(data.generatedAt || bust)}`, {
            cache: 'no-store',
          })
            .then((r) => r.json())
            .then((yd) => setYearData(yd))
            .catch(() => {});
        }
      })
      .catch((err) => console.error('Failed to load index.json', err));
  }, []);

  const handlePickYear = useCallback(
    (yr) => {
      setSelectedYear(yr);
      setShowYearPicker(false);
      setFreeExplore(false);
      setAutoPlay(false);
      setQueriedCity(null);
      setChapterIdx(0);
      setLoadingYear(true);

      const ver = encodeURIComponent(indexData?.generatedAt || Date.now());
      fetch(`/data/years/${yr}.json?v=${ver}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((data) => {
          setYearData(data);
          setLoadingYear(false);
        })
        .catch((err) => {
          console.error('Failed to load year data', err);
          setLoadingYear(false);
        });
    },
    [indexData]
  );

  const chapters = yearData?.chapters || [];
  const activeChapter = freeExplore ? null : chapters[chapterIdx] || null;

  // Auto-play timer (advances every 4.5s while active)
  useEffect(() => {
    if (!autoPlay || showYearPicker || freeExplore || chapters.length === 0) return;
    const timer = setInterval(() => {
      setChapterIdx((prev) => {
        if (prev >= chapters.length - 1) {
          setAutoPlay(false);
          return prev;
        }
        return prev + 1;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [autoPlay, showYearPicker, freeExplore, chapters.length]);

  const handleTogglePlay = useCallback(() => {
    setFreeExplore(false);
    setQueriedCity(null);
    setAutoPlay((currentlyPlaying) => {
      if (currentlyPlaying) return false;
      // Give immediate visual feedback: restart from chapter 0 if at end, otherwise jump to next chapter now
      setChapterIdx((prev) => (prev >= chapters.length - 1 ? 0 : prev + 1));
      return true;
    });
  }, [chapters.length]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e) => {
      if (showYearPicker) return;
      if (e.key === 'ArrowRight') {
        setAutoPlay(false);
        setChapterIdx((i) => Math.min(chapters.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setAutoPlay(false);
        setChapterIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showYearPicker, chapters.length]);

  const handleSelectCityId = useCallback(
    (cityId) => {
      if (!yearData) return;
      const city = yearData.cities.find((c) => c.id === cityId);
      if (!city) return;
      setQueriedCity(city);
    },
    [yearData]
  );

  const handleFlyToCity = useCallback((city) => {
    setQueriedCity(city);
    setFlyTarget({
      center: city.center,
      zoom: 10.2,
      pitch: 0,
      bearing: 0,
      ts: Date.now(),
    });
  }, []);

  const handleFlyToCountry = useCallback((country) => {
    setQueriedCity(null);
    const span = Math.max(
      country.bbox[2] - country.bbox[0],
      country.bbox[3] - country.bbox[1]
    );
    const zoom = span > 15 ? 4.2 : span > 6 ? 5.2 : span > 2 ? 6.5 : 8.2;
    setFlyTarget({
      center: country.center,
      zoom,
      pitch: 42,
      bearing: -25,
      ts: Date.now(),
    });
  }, []);

  // Compute Telemetry Signal Bar heights from year stats
  const telemetry = useMemo(() => {
    if (!yearData?.summary) return { d: 60, n: 70, k: 50 };
    const s = yearData.summary;
    const d = Math.min(100, Math.max(18, Math.round((s.activeDays / 365) * 100)));
    const n = Math.min(100, Math.max(18, Math.round((s.citiesCount / 140) * 100)));
    const k = Math.min(100, Math.max(18, Math.round((s.totalKm / 140000) * 100)));
    return { d, n, k };
  }, [yearData]);

  const tickerText = useMemo(() => {
    const items = yearData?.ticker || [
      'CHRONO//MAP ONLINE — SELECT AN ARCHIVE YEAR TO INITIALIZE NEURAL TRACE',
    ];
    return items.join('   //   ') + '   //   ';
  }, [yearData]);

  return (
    <div className="app-shell">
      {/* WarGames × Cyberpunk Vector Tactical Map */}
      <CyberMap
        yearData={yearData}
        activeChapter={activeChapter}
        isSpinning={showYearPicker}
        onSelectCity={handleSelectCityId}
        flyTarget={flyTarget}
      />
      <div className="sc-vignette" />

      {/* Top HUD */}
      {!showYearPicker && (
        <header className="top-hud">
          <div className="sc-panel hud-bar">
            <div className="brand-chip">
              <div className="brand-logo">CM</div>
              <span className="sc-titlebar-text brand-name-full">CHRONO//MAP</span>
            </div>

            <button
              className="sc-btn sc-btn-primary"
              onClick={() => {
                setAutoPlay(false);
                setShowYearPicker(true);
              }}
            >
              <Calendar size={13} />
              {selectedYear === 'all' ? '2011–2026' : selectedYear || 'YEAR'}
            </button>

            <button
              className={`sc-btn ${autoPlay ? 'sc-btn-active' : ''}`}
              onClick={handleTogglePlay}
              title={autoPlay ? 'Pause guided tour' : 'Auto-play guided chapter tour'}
            >
              {autoPlay ? <Pause size={13} /> : <Play size={13} />}
              <span className="brand-name-full">{autoPlay ? 'PAUSE' : 'PLAY'}</span>
            </button>

            <button
              className={`sc-btn ${freeExplore ? 'sc-btn-active' : ''}`}
              onClick={() => {
                setAutoPlay(false);
                setFreeExplore((f) => !f);
              }}
              title="Toggle Free Explore mode"
            >
              <Compass size={13} />
              <span className="brand-name-full">{freeExplore ? 'STORY' : 'EXPLORE'}</span>
            </button>

            {!freeExplore && chapters.length > 0 && (
              <div className="chapter-dots" role="tablist" aria-label="Chapters">
                {chapters.map((ch, idx) => (
                  <button
                    key={ch.id}
                    className={`chapter-dot ${
                      idx === chapterIdx ? 'active' : idx < chapterIdx ? 'done' : ''
                    }`}
                    title={ch.title}
                    onClick={() => {
                      setAutoPlay(false);
                      setChapterIdx(idx);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Cyberpunk Telemetry Signal Meter */}
          <div className="sc-panel telemetry-meter" title="D: Active Days | N: City Nodes | K: Distance">
            <div className="sc-inset telemetry-bars">
              <div className="telemetry-col">
                <div className="telemetry-bar" style={{ height: `${telemetry.d}%`, background: '#fcee0a', boxShadow: '0 0 8px #fcee0a' }} />
                <span className="telemetry-label" style={{ color: '#fcee0a' }}>D</span>
              </div>
              <div className="telemetry-col">
                <div className="telemetry-bar" style={{ height: `${telemetry.n}%`, background: '#00f0ff', boxShadow: '0 0 8px #00f0ff' }} />
                <span className="telemetry-label" style={{ color: '#00f0ff' }}>N</span>
              </div>
              <div className="telemetry-col">
                <div className="telemetry-bar" style={{ height: `${telemetry.k}%`, background: '#ff2a85', boxShadow: '0 0 8px #ff2a85' }} />
                <span className="telemetry-label" style={{ color: '#ff2a85' }}>K</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="stat-label">TELEMETRY</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#e6f7ff' }}>
                {yearData?.summary?.totalKm?.toLocaleString() || '0'} km
              </span>
            </div>
          </div>
        </header>
      )}

      {/* Wrapped Story Tactical Card */}
      {!showYearPicker && !freeExplore && !loadingYear && (
        <StoryCard
          yearData={yearData}
          chapter={activeChapter}
          chapterIndex={chapterIdx}
          totalChapters={chapters.length}
          autoPlay={autoPlay}
          onPrev={() => {
            setAutoPlay(false);
            setChapterIdx((i) => Math.max(0, i - 1));
          }}
          onNext={() => {
            setAutoPlay(false);
            setChapterIdx((i) => Math.min(chapters.length - 1, i + 1));
          }}
          onOpenYearPicker={() => {
            setAutoPlay(false);
            setShowYearPicker(true);
          }}
          onFlyToCity={handleFlyToCity}
          onFlyToCountry={handleFlyToCountry}
        />
      )}

      {/* City Inspector Panel (First Visit, Visits, Last Visit) */}
      {!showYearPicker && queriedCity && (
        <div className="sc-panel query-popup" role="dialog" aria-label={`City details for ${queriedCity.name}`}>
          <div className="sc-titlebar">
            <span className="sc-titlebar-text">NODE // {queriedCity.name}</span>
            <button
              className="sc-btn"
              style={{ padding: '2px 5px' }}
              onClick={() => setQueriedCity(null)}
              aria-label="Close city panel"
            >
              <X size={12} />
            </button>
          </div>
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: '#84a4c4', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>{queriedCity.country}</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: queriedCity.isHome
                    ? '#fcee0a'
                    : queriedCity.isWork
                    ? '#ff2a85'
                    : '#00f0ff',
                }}
              >
                {queriedCity.isHome ? 'HOME HQ' : queriedCity.isWork ? 'WORK HUB' : 'SERVER NODE'}
              </strong>
            </div>

            <div className="stat-grid" style={{ gridTemplateColumns: '1fr' }}>
              <div className="sc-inset stat-tile">
                <span className="stat-label">FIRST VISIT</span>
                <span className="stat-value">{formatVisitDate(queriedCity.firstVisit)}</span>
              </div>
              <div className="sc-inset stat-tile">
                <span className="stat-label">NUMBER OF VISITS</span>
                <span className="stat-value">
                  {queriedCity.visits.toLocaleString()}{' '}
                  <span style={{ fontSize: 11, color: '#84a4c4', fontWeight: 400 }}>
                    ({queriedCity.days} {queriedCity.days === 1 ? 'day' : 'days'})
                  </span>
                </span>
              </div>
              <div className="sc-inset stat-tile">
                <span className="stat-label">LAST VISIT</span>
                <span className="stat-value">{formatVisitDate(queriedCity.lastVisit)}</span>
              </div>
            </div>

            <button
              className="sc-btn"
              onClick={() => handleFlyToCity(queriedCity)}
              style={{ width: '100%' }}
            >
              <Crosshair size={13} /> ZOOM INTO CITY
            </button>
          </div>
        </div>
      )}

      {/* Year Picker Modal */}
      {showYearPicker && (
        <YearPickerModal
          indexData={indexData}
          currentYear={selectedYear}
          onPickYear={handlePickYear}
          onClose={() => setShowYearPicker(false)}
        />
      )}

      {/* Cyberpunk Bottom Netfeed Ticker */}
      <footer className="sc-ticker">
        <div className="sc-ticker-badge">
          <Radio size={11} /> NETFEED
        </div>
        <div style={{ overflow: 'hidden', flex: 1 }}>
          <div className="sc-ticker-track">
            <span>{tickerText}</span>
            <span>{tickerText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
