import React, { useEffect, useRef } from 'react';
import * as maplibreglNS from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const maplibregl =
  (maplibreglNS?.Map ? maplibreglNS : null) ||
  (maplibreglNS?.default?.Map ? maplibreglNS.default : null) ||
  globalThis.maplibregl;
import { createCyberpunkMapStyle } from '../map/cyberpunkStyle';
import {
  buildArcsGeoJSON,
  buildCityTowersGeoJSON,
  buildCityDetailGeoJSON,
  buildPacketRoutes,
  computePacketFrame,
} from '../map/geoHelpers';

export default function CyberMap({
  yearData,
  activeChapter,
  isSpinning,
  onSelectCity,
  flyTarget,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const routesRef = useRef([]);
  const animFrameRef = useRef(null);
  const onSelectCityRef = useRef(onSelectCity);

  useEffect(() => {
    onSelectCityRef.current = onSelectCity;
  }, [onSelectCity]);

  // 1. Initialize Dead-Flat WarGames × Cyberpunk Vector Map (pitch: 0, bearing: 0 — zero skew!)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const isMobile = window.innerWidth <= 768;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: createCyberpunkMapStyle(),
      center: [22, 6],
      zoom: isMobile ? 0.55 : 1.15,
      pitch: 0,
      bearing: 0,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      antialias: true,
      renderWorldCopies: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    map.on('load', () => {
      readyRef.current = true;
      map.fitBounds(
        [
          [-132, -68],
          [179, 68],
        ],
        {
          padding: isMobile
            ? { top: 64, bottom: 120, left: 10, right: 10 }
            : { top: 56, bottom: 44, left: 24, right: 24 },
          duration: 0,
        }
      );
    });

    const clickableLayers = ['sc-server-outer', 'sc-city-dots', 'sc-city-labels'];

    // Forgiving 14px bounding-box hit test so tapping/clicking city nodes feels effortless on desktop & mobile
    map.on('click', (e) => {
      const existingLayers = clickableLayers.filter((id) => map.getLayer(id));
      if (existingLayers.length === 0) return;
      const pad = 14;
      const hits = map.queryRenderedFeatures(
        [
          [e.point.x - pad, e.point.y - pad],
          [e.point.x + pad, e.point.y + pad],
        ],
        { layers: existingLayers }
      );
      const feat = hits?.[0];
      if (feat?.properties?.id && onSelectCityRef.current) {
        onSelectCityRef.current(feat.properties.id);
      }
    });

    for (const layerId of clickableLayers) {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
    }

    mapRef.current = map;

    // Animated Data Packets + Server Node Radar Pulse Loop (~30fps)
    let lastTick = 0;
    const animatePackets = (now) => {
      animFrameRef.current = requestAnimationFrame(animatePackets);
      if (!readyRef.current || !mapRef.current || now - lastTick < 34) return;
      lastTick = now;

      const m = mapRef.current;
      const packetsSrc = m.getSource('sc-packets');
      const trailsSrc = m.getSource('sc-packet-trails');
      if (!packetsSrc || !trailsSrc) return;

      const timeSec = now / 1000;
      const zoom = m.getZoom();

      if (routesRef.current.length > 0) {
        const { heads, trails } = computePacketFrame(routesRef.current, timeSec, zoom);
        packetsSrc.setData(heads);
        trailsSrc.setData(trails);
      }

      // Pulse server node radar rings smoothly
      if (m.getLayer('sc-server-pulse')) {
        const pulse = (timeSec * 0.7) % 1;
        m.setPaintProperty('sc-server-pulse', 'circle-radius', 7 + pulse * 15);
        m.setPaintProperty('sc-server-pulse', 'circle-stroke-opacity', (1 - pulse) * 0.75);
      }
    };
    animFrameRef.current = requestAnimationFrame(animatePackets);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
  }, []);

  // 2. When Year Picker is open, show full flat WarGames world view (Americas to NZ & Antarctica)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isSpinning || !readyRef.current) return;
    const isMobile = window.innerWidth <= 768;
    map.fitBounds(
      [
        [-132, -68],
        [179, 68],
      ],
      {
        padding: isMobile
          ? { top: 64, bottom: 120, left: 10, right: 10 }
          : { top: 56, bottom: 44, left: 24, right: 24 },
        duration: 900,
      }
    );
  }, [isSpinning]);

  // 3. Push Year GeoJSON layers & precompute packet routes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !yearData) return;

    const activeCityId = activeChapter?.type === 'city' ? activeChapter.cityId : null;
    routesRef.current = buildPacketRoutes(
      yearData.arcs,
      activeChapter?.highlightArc || null,
      yearData.cityPaths,
      activeCityId
    );

    const applySources = () => {
      const arcsSrc = map.getSource('sc-arcs');
      const towersSrc = map.getSource('sc-towers');
      const labelsSrc = map.getSource('sc-labels');
      const pathsSrc = map.getSource('sc-city-paths');
      const hotspotsSrc = map.getSource('sc-hotspots');

      if (!arcsSrc || !towersSrc || !labelsSrc || !pathsSrc || !hotspotsSrc) return;

      const arcsGeo = buildArcsGeoJSON(yearData.arcs, activeChapter?.highlightArc || null);
      const { towers, labels } = buildCityTowersGeoJSON(yearData.cities);
      const { paths, hotspots } = buildCityDetailGeoJSON(yearData, activeCityId);

      arcsSrc.setData(arcsGeo);
      towersSrc.setData(towers);
      labelsSrc.setData(labels);
      pathsSrc.setData(paths);
      hotspotsSrc.setData(hotspots);
    };

    if (readyRef.current && map.isStyleLoaded()) {
      applySources();
    } else {
      map.once('load', applySources);
    }
  }, [yearData, activeChapter]);

  // 4. Fly camera smoothly (always flat pitch: 0, bearing: 0)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeChapter?.camera || isSpinning) return;

    const { center, zoom } = activeChapter.camera;
    const isMobile = window.innerWidth <= 768;
    const isOverview = activeChapter.type === 'globe' || activeChapter.type === 'summary';

    const doFly = () => {
      if (isOverview) {
        map.fitBounds(
          [
            [-132, -68],
            [179, 68],
          ],
          {
            padding: isMobile
              ? { top: 68, bottom: 200, left: 8, right: 8 }
              : { top: 58, bottom: 44, left: 220, right: 28 },
            duration: 1400,
          }
        );
        return;
      }

      map.flyTo({
        center,
        zoom: isMobile ? Math.max(1.0, zoom - 0.5) : zoom,
        pitch: 0,
        bearing: 0,
        duration: 1600,
        essential: true,
        padding: isMobile
          ? { top: 68, bottom: 210, left: 8, right: 8 }
          : { top: 56, bottom: 44, left: 390, right: 24 },
      });
    };

    if (readyRef.current) {
      doFly();
    } else {
      map.once('load', doFly);
    }
  }, [activeChapter, isSpinning]);

  // 5. Explicit fly target (e.g. clicking a city chip or server node)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget || !readyRef.current) return;

    const isMobile = window.innerWidth <= 768;
    map.flyTo({
      center: flyTarget.center,
      zoom: flyTarget.zoom ?? 10.2,
      pitch: 0,
      bearing: 0,
      duration: 1400,
      essential: true,
      padding: isMobile
        ? { top: 68, bottom: 180, left: 8, right: 8 }
        : { top: 56, bottom: 44, left: 340, right: 24 },
    });
  }, [flyTarget]);

  return <div ref={containerRef} className="map-container" />;
}
