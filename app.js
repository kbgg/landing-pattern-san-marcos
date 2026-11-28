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
  if (!wind) return;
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
      const reported = new Date(next.timestamp).toLocaleTimeString('en-US', {
        timeZone: 'America/Chicago', timeZoneName: 'short'
      });
      statusOverlay.title = 'Last San Marcos observation: ' + reported;
      freshness.observe(next.timestamp, now);
      wind = filtered;
      updateExpiry();
    }
  });
  socket.connect();
}

document.addEventListener('visibilitychange', updateExpiry);
if (window.mapboxgl && mapboxgl.supported()) {
  mapboxgl.accessToken = mapToken;
  map = new mapboxgl.Map({
    container: 'map', style: 'mapbox://styles/kbgg/ckxqpvybp1ra215o5zu972bsa',
    zoom: 16, center: DEFAULT_TARGET
  });
  const element = document.createElement('div');
  element.className = 'marker';
  const marker = new mapboxgl.Marker({ element }).setLngLat(target).addTo(map);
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
    target = [event.lngLat.lng, event.lngLat.lat];
    marker.setLngLat(target);
    render();
  });
}
startStation();
