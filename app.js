'use strict';

// Public browser token and map style from the original Canopy Coach.
const mapToken = 'pk.eyJ1Ijoia2JnZyIsImEiOiJja3hxcG92NDAyNnlmMnJwZXZtYzc0cjF1In0.JD6Pkq154SRXAvZS27KODA';

const field = id => document.getElementById(id);
const live = field('liveWind');
const speed = field('windSpeed');
const direction = field('windDirection');
const glide = field('canopyGlideRatio');
const forward = field('canopyForwardSpeed');
const pretty = value => Number(Number(value).toFixed(1));
const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short'
});
let manual = { speed: speed.value, direction: direction.value };
let reading = null;
let connection = 'Connecting to the station…';
let socket;
let map;
let marker;
let target;
let mapReady = false;

function render() {
  const fresh = reading && Date.now() - reading.timestamp <= MAX_WIND_AGE;
  const available = !live.checked || (fresh && socket?.connected);
  speed.disabled = direction.disabled = live.checked;
  if (live.checked && available) {
    speed.max = Math.max(30, Math.ceil(reading.speed));
    direction.max = Math.max(359.99, reading.direction);
    speed.value = reading.speed;
    direction.value = reading.direction;
  }
  const observed = reading ? timeFormat.format(reading.timestamp) : '';
  let status = 'Manual wind settings';
  if (live.checked) {
    if (available) status = 'Live surface wind · Observed ' + observed;
    else if (reading && !fresh) status = 'Stale wind · Last observation ' + observed;
    else status = connection;
  }
  if (field('feedStatus').textContent !== status) field('feedStatus').textContent = status;

  const speedText = available ? pretty(speed.value) + ' mph' : '—';
  const dirText = available ? pretty(direction.value) + '°' : '—';
  field('windSpeedLabel').textContent = 'Wind speed · ' + speedText;
  field('windDirectionLabel').textContent = 'Wind from · ' + dirText;
  field('canopyGlideRatioLabel').textContent = 'Glide ratio · ' + glide.value;
  field('canopyForwardSpeedLabel').textContent = 'Forward speed · ' + forward.value + ' mph';

  const coords = available ? patternCoordinates(target, +speed.value, +direction.value, +forward.value, +glide.value) : [];
  let message = 'Tap the map to place a landing target.';
  if (!available) message = 'Waiting for fresh station winds. Turn off live winds to enter a scenario.';
  else if (+speed.value >= +forward.value || +glide.value <= 0) message = 'No flyable model for this wind, forward speed and glide ratio.';
  else if (target) message = 'Modeled final faces into the wind. Tap to move the target.';
  if (!map) message += ' Map unavailable.';
  field('patternStatus').textContent = message;
  if (mapReady) {
    map.getSource('pattern').setData({ type: 'FeatureCollection', features: coords.length
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] });
  }
}

function startStation() {
  connection = 'Connecting to the station…';
  reading = null;
  if (!window.io) {
    connection = 'Wind feed unavailable. Reload to retry.';
    return;
  }
  socket = window.io('https://houstonclock.skydivespaceland.com', {
    transports: ['websocket'], path: '/socket.io/', autoConnect: false
  });
  socket.on('connect', () => {
    connection = 'Connected · Waiting for San Marcos winds…';
    socket.emit('join', 'announcements');
    render();
  });
  socket.on('weather-announcement', data => {
    const next = readStation(data);
    if (next && reading && next.timestamp < reading.timestamp) return;
    reading = next;
    connection = 'No valid San Marcos wind reading.';
    render();
  });
  function reconnecting() {
    connection = 'Station disconnected · Reconnecting…';
    render();
  }
  socket.on('disconnect', reconnecting);
  socket.on('connect_error', reconnecting);
  socket.connect();
}

live.addEventListener('change', () => {
  if (live.checked) {
    manual = { speed: speed.value, direction: direction.value };
    startStation();
  } else {
    if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null; }
    reading = null;
    speed.max = Math.max(30, Math.ceil(+manual.speed));
    speed.value = manual.speed;
    direction.value = manual.direction;
  }
  render();
});
for (const slider of [speed, direction, glide, forward]) slider.addEventListener('input', render);

// Check age even when the station stops sending packets.
setInterval(() => { if (live.checked && reading && Date.now() - reading.timestamp > MAX_WIND_AGE) render(); }, 1000);
document.addEventListener('visibilitychange', render);
if (window.mapboxgl && mapboxgl.supported()) {
  mapboxgl.accessToken = mapToken;
  map = new mapboxgl.Map({
    container: 'map', style: 'mapbox://styles/kbgg/ckxqpvybp1ra215o5zu972bsa',
    zoom: 16, center: [-97.770935, 29.771502]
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
    target = [event.lngLat.lng, event.lngLat.lat];
    if (!marker) {
      const element = document.createElement('div');
      element.className = 'marker';
      marker = new mapboxgl.Marker(element);
    }
    marker.setLngLat(target).addTo(map);
    render();
  });
}
startStation();
render();
