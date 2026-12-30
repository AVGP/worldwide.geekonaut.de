import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Building2,
  Globe,
  Plane,
  Compass,
  Award,
  Calendar,
} from 'lucide-react';

const MODE_COLORS = {
  FLYING: '#ff2a85',
  DRIVING: '#fcee0a',
  RAIL: '#00f0ff',
  BUS: '#ff7b00',
  CYCLING: '#39ff14',
  WALKING: '#b967ff',
  WATER: '#00b8ff',
  OTHER: '#84a4c4',
};

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function getAdvisorIcon(type) {
  switch (type) {
    case 'city':
      return <Building2 size={22} />;
    case 'journey':
      return <Plane size={22} />;
    case 'country':
      return <Compass size={22} />;
    case 'summary':
      return <Award size={22} />;
    default:
      return <Globe size={22} />;
  }
}

export default function StoryCard({
  yearData,
  chapter,
  chapterIndex,
  totalChapters,
  autoPlay,
  onPrev,
  onNext,
  onOpenYearPicker,
  onFlyToCity,
  onFlyToCountry,
}) {
  const [collapsed, setCollapsed] = useState(false);

  if (!chapter || !yearData) return null;

  const isSummary = chapter.type === 'summary';
  const maxModeKm = Math.max(1, ...(yearData.modes || []).map((m) => m.km));
  const maxMonthKm = Math.max(1, ...(yearData.summary?.monthKm || [1]));

  return (
    <aside className={`sc-panel story-dock ${collapsed ? 'collapsed' : ''}`}>
      <div className="sc-titlebar">
        <span className="sc-titlebar-text">
          {chapter.badge} ({chapterIndex + 1}/{totalChapters})
        </span>
        <button
          className="sc-btn"
          style={{ padding: '2px 6px' }}
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand card' : 'Collapse card'}
        >
          {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>
      {autoPlay && (
        <div className="autoplay-track" aria-label="Auto-play progress">
          <div key={chapter.id} className="autoplay-fill" />
        </div>
      )}

      <div className="story-body">
        <div className="advisor-row">
          <div className="advisor-avatar">{getAdvisorIcon(chapter.type)}</div>
          <div style={{ minWidth: 0 }}>
            <div className="stat-label" style={{ marginBottom: 2 }}>
              NETLINK // {chapter.advisor?.toUpperCase()}
            </div>
            <h2 className="story-title">{chapter.title}</h2>
            <p className="story-subtitle">{chapter.subtitle}</p>
          </div>
        </div>

        {chapter.stats && chapter.stats.length > 0 && (
          <div className="stat-grid">
            {chapter.stats.map((st) => (
              <div key={st.label} className="sc-inset stat-tile">
                <span className="stat-label">{st.label}</span>
                <span className="stat-value">{st.value}</span>
              </div>
            ))}
          </div>
        )}

        {isSummary && (
          <>
            {/* Transport Mode Breakdown */}
            <div>
              <div className="stat-label" style={{ marginBottom: 5 }}>
                TRANSIT BUDGET BREAKDOWN (KM)
              </div>
              <div className="sc-inset" style={{ padding: 8 }}>
                <div className="mode-list">
                  {yearData.modes.slice(0, 6).map((m) => (
                    <div key={m.mode} className="mode-row">
                      <span style={{ color: MODE_COLORS[m.mode] || '#fff', fontWeight: 700 }}>
                        {m.mode}
                      </span>
                      <div className="mode-track">
                        <div
                          className="mode-fill"
                          style={{
                            width: `${Math.max(4, Math.round((m.km / maxModeKm) * 100))}%`,
                            background: MODE_COLORS[m.mode] || '#3ab4f2',
                          }}
                        />
                      </div>
                      <span style={{ textAlign: 'right', color: '#d7e8fc' }}>
                        {m.km.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Monthly Distance Histogram */}
            <div>
              <div className="stat-label" style={{ marginBottom: 5 }}>
                MONTHLY ACTIVITY (JAN–DEC)
              </div>
              <div className="sc-inset mini-chart">
                {(yearData.summary.monthKm || []).map((km, idx) => (
                  <div key={idx} className="mini-bar-col" title={`${MONTH_INITIALS[idx]}: ${km.toLocaleString()} km`}>
                    <div
                      className="mini-bar"
                      style={{ height: `${Math.max(5, Math.round((km / maxMonthKm) * 100))}%` }}
                    />
                    <span className="mini-bar-lbl">{MONTH_INITIALS[idx]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick-Jump Top Cities */}
            <div>
              <div className="stat-label" style={{ marginBottom: 5 }}>
                JUMP TO 3D CYBER-CITY GRID
              </div>
              <div className="city-jump-list">
                {yearData.cities.slice(0, 8).map((c) => (
                  <button
                    key={c.id}
                    className="city-jump-chip"
                    onClick={() => onFlyToCity(c)}
                  >
                    {c.name} ({c.days}d)
                  </button>
                ))}
              </div>
            </div>

            {/* Quick-Jump Top Countries */}
            {yearData.countries.length > 1 && (
              <div>
                <div className="stat-label" style={{ marginBottom: 5 }}>
                  EXPLORED COUNTRIES ({yearData.countries.length})
                </div>
                <div className="city-jump-list">
                  {yearData.countries.slice(0, 8).map((co) => (
                    <button
                      key={co.code}
                      className="city-jump-chip"
                      onClick={() => onFlyToCountry(co)}
                    >
                      {co.name} ({co.days}d)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="story-nav">
        <button className="sc-btn" onClick={onPrev} disabled={chapterIndex === 0}>
          <ChevronLeft size={14} /> PREV
        </button>

        {chapterIndex < totalChapters - 1 ? (
          <button className="sc-btn sc-btn-primary" onClick={onNext}>
            NEXT <ChevronRight size={14} />
          </button>
        ) : (
          <button className="sc-btn sc-btn-green" onClick={onOpenYearPicker}>
            <Calendar size={13} /> PICK YEAR
          </button>
        )}
      </div>
    </aside>
  );
}
