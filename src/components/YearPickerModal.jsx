import React from 'react';
import { Globe, Plane, MapPin, Sparkles, X } from 'lucide-react';

export default function YearPickerModal({ indexData, currentYear, onPickYear, onClose }) {
  if (!indexData) return null;

  const maxKm = Math.max(1, ...indexData.years.map((y) => y.totalKm));
  const all = indexData.allTime;

  return (
    <div className="year-modal-backdrop" role="dialog" aria-modal="true" aria-label="Select Year">
      <div className="sc-panel year-modal">
        <div className="sc-titlebar">
          <span className="sc-titlebar-text">CHRONO//MAP // SELECT YEAR</span>
          {currentYear && (
            <button
              className="sc-btn"
              style={{ padding: '2px 6px' }}
              onClick={onClose}
              aria-label="Close year picker"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="year-modal-content">
          <div className="sc-inset year-hero">
            <div>
              <h1>NEURAL TIMELINE // 2011–2026</h1>
              <p>
                Select a year to jack into your cyberpunk movement grid — zooming into countries
                &amp; neon 3D cities you traversed.
              </p>
            </div>
            <button
              className="sc-btn sc-btn-primary"
              onClick={() => onPickYear('all')}
              style={{ whiteSpace: 'nowrap' }}
            >
              <Sparkles size={14} />
              ALL YEARS ({(all.totalKm / 1000).toFixed(0)}k km)
            </button>
          </div>

          <div className="year-grid">
            {indexData.years.map((y) => {
              const pct = Math.max(6, Math.round((y.totalKm / maxKm) * 100));
              const isSelected = currentYear === y.year;
              return (
                <button
                  key={y.year}
                  className="year-card"
                  onClick={() => onPickYear(y.year)}
                  style={
                    isSelected
                      ? {
                          borderTopColor: '#ffd84d',
                          borderLeftColor: '#ffd84d',
                          background: 'linear-gradient(180deg, #335580 0%, #203959 100%)',
                        }
                      : undefined
                  }
                >
                  <div className="year-card-top">
                    <span className="year-card-yr">{y.year}</span>
                    <span className="year-card-km">{y.totalKm.toLocaleString()} km</span>
                  </div>

                  <div className="year-card-bar">
                    <div className="year-card-bar-fill" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="year-card-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Globe size={10} /> {y.countriesCount}c
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <MapPin size={10} /> {y.citiesCount}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Plane size={10} /> {y.flightsCount}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
