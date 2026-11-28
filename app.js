'use strict';

// Public browser token and map style from the original Canopy Coach.
const mapToken = 'pk.eyJ1Ijoia2JnZyIsImEiOiJja3hxcG92NDAyNnlmMnJwZXZtYzc0cjF1In0.JD6Pkq154SRXAvZS27KODA';

const FORWARD_SPEED_MPH = 25;
const GLIDE_RATIO = 2.5;
let filter = new RollingWind();
let wind;
let map;
let marker;
let target;
let mapReady = false;

function render() {
  if (!mapReady) return;
  const fresh = wind && Date.now() - wind.timestamp <= MAX_WIND_AGE;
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

function resetWind() {
  filter = new RollingWind();
  wind = null;
  render();
}

function startStation() {
  if (!window.io) return;
  const socket = window.io('https://houstonclock.skydivespaceland.com', {
    transports: ['websocket'], path: '/socket.io/', autoConnect: false
  });
  socket.on('connect', () => socket.emit('join', 'announcements'));
  socket.on('disconnect', resetWind);
  socket.on('weather-announcement', data => {
    const next = readStation(data);
    if (!next || Date.now() - next.timestamp > MAX_WIND_AGE) {
      if (wind && (!next || Date.now() - wind.timestamp > MAX_WIND_AGE)) resetWind();
      return;
    }
    const filtered = filter.update(next);
    if (filtered) {
      wind = filtered;
      if (target) render();
    }
  });
  socket.connect();
}

function expireWind() {
  if (wind && Date.now() - wind.timestamp > MAX_WIND_AGE) resetWind();
}
setInterval(expireWind, 1000);
document.addEventListener('visibilitychange', expireWind);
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
