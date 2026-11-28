'use strict';

// Public browser token and map style from the original Canopy Coach.
const mapToken = 'pk.eyJ1Ijoia2JnZyIsImEiOiJja3hxcG92NDAyNnlmMnJwZXZtYzc0cjF1In0.JD6Pkq154SRXAvZS27KODA';

const FORWARD_SPEED_MPH = 25;
const GLIDE_RATIO = 2.5;
const DEFAULT_TARGET = [-97.770892, 29.769490];
const statusOverlay = document.getElementById('wind-status');
const filter = new RollingWind();
const freshness = new WindFreshness();
let expiryTimer;
let wind;
let map;
let target = DEFAULT_TARGET;
let mapReady = false;
let framePattern = true;
let userMovedMap = false;
const stationClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', timeStyle: 'medium'
});

function render() {
  const state = freshness.state(Date.now());
  const fresh = state === 'live';
  statusOverlay.hidden = fresh;
  const message = state === 'stale' ? 'Wind data stale...' : 'Loading wind data...';
  if (!fresh && statusOverlay.textContent !== message) statusOverlay.textContent = message;
  if (!mapReady) return;
  const coordinates = fresh
    ? patternCoordinates(target, wind.speed, wind.direction, FORWARD_SPEED_MPH, GLIDE_RATIO)
    : [];
  if (framePattern && coordinates.length) {
    framePattern = false;
    const view = map.getContainer();
    if (!userMovedMap && (view.clientWidth <= 960 || view.clientHeight <= 500)) {
      const bounds = new mapboxgl.LngLatBounds();
      for (const coordinate of coordinates) bounds.extend(coordinate);
      const style = getComputedStyle(statusOverlay);
      const padding = {};
      for (const side of ['top', 'right', 'bottom', 'left']) {
        padding[side] = 24 + parseFloat(style.getPropertyValue('padding-' + side));
      }
      map.fitBounds(bounds, { padding, maxZoom: 16, duration: 0 });
    }
  }
  map.getSource('pattern').setData({
    type: 'FeatureCollection',
    features: coordinates.length ? [{
      type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates }
    }] : []
  });
}

function updateExpiry() {
  clearTimeout(expiryTimer);
  render();
  if (!wind || document.hidden) return;
  const remaining = Math.max(freshness.expiresAt, freshness.loadingUntil) - Date.now();
  if (remaining >= 0) expiryTimer = setTimeout(updateExpiry, remaining + 1);
}

function startStation() {
  if (!window.io) return;
  const socket = window.io('https://houstonclock.skydivespaceland.com', {
    transports: ['websocket'], path: '/socket.io/', autoConnect: false
  });
  socket.on('connect', () => socket.emit('join', 'announcements'));
  socket.on('weather-announcement', data => {
    const now = Date.now();
    const next = readStation(data, now);
    if (!next) return;
    const filtered = filter.update(next);
    if (filtered) {
      statusOverlay.title = 'Last San Marcos observation: ' + stationClock.format(next.timestamp) + ' Central';
      freshness.observe(next.timestamp, now);
      wind = filtered;
      updateExpiry();
    }
  });
  function pause() {
    clearTimeout(expiryTimer);
    socket.disconnect();
  }
  function resume() {
    if (document.hidden) return;
    updateExpiry();
    if (!socket.connected) socket.connect();
  }
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', resume);
  resume();
}

if (window.mapboxgl && mapboxgl.supported()) {
  mapboxgl.accessToken = mapToken;
  map = new mapboxgl.Map({
    container: 'map', style: 'mapbox://styles/kbgg/ckxqpvybp1ra215o5zu972bsa',
    zoom: 16, center: DEFAULT_TARGET, trackResize: false
  });
  const element = document.createElement('div');
  element.className = 'marker';
  const marker = new mapboxgl.Marker({ element }).setLngLat(target).addTo(map);
  // The Duo can change its content viewport without a page reload.
  const resize = new ResizeObserver(() => {
    framePattern = true;
    map.resize();
    if (mapReady) render();
  });
  resize.observe(map.getContainer());
  map.on('movestart', event => {
    if (event.originalEvent) userMovedMap = true;
  });
  map.on('load', () => {
    map.addSource('pattern', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'pattern', type: 'line', source: 'pattern',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-opacity': 0.7, 'line-width': 6 }
    });
    mapReady = true;
    render();
  });
  map.on('click', event => {
    userMovedMap = true;
    target = [event.lngLat.lng, event.lngLat.lat];
    marker.setLngLat(target);
    render();
  });
}
startStation();
