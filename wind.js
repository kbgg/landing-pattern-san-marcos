'use strict';

const MAX_WIND_AGE = 60_000;

// SSM reports about every two seconds. Its reported time has been observed
// 60–61 seconds behind receipt. Bound that allowance and verify progression
// before switching from observation-age expiry to a receipt-based timeout.
const MAX_STATION_LAG = 75_000;

class WindFreshness {
  previous = null;
  expiresAt = -Infinity;
  loadingUntil = -Infinity;

  // Only called for distinct, strictly increasing observation timestamps.
  observe(timestamp, receivedAt) {
    const previous = this.previous;
    this.previous = { timestamp, receivedAt };
    const lag = receivedAt - timestamp;
    this.expiresAt = timestamp + MAX_WIND_AGE;
    this.loadingUntil = -Infinity;
    if (lag > MAX_STATION_LAG) return;

    if (!previous) {
      // Briefly await the next sample if the initial cached snapshot is late.
      if (lag > MAX_WIND_AGE) this.loadingUntil = receivedAt + 6_000;
      return;
    }
    const elapsed = receivedAt - previous.receivedAt;
    const advance = timestamp - previous.timestamp;
    if (elapsed >= 500 && elapsed <= MAX_WIND_AGE &&
        Math.abs(advance - elapsed) <= 2_500) {
      this.expiresAt = receivedAt + MAX_WIND_AGE;
    }
  }

  state(now) {
    if (!this.previous || now <= this.loadingUntil) return 'loading';
    return now <= this.expiresAt ? 'live' : 'stale';
  }
}

function readStation(announcement, now = Date.now()) {
  const reading = announcement?.SSM;
  if (!reading || (reading.location && reading.location !== 'SSM')) return null;
  const { windSpeed: speed, windDirection: direction, time } = reading;
  const timestamp = typeof time === 'string' ? Date.parse(time) : NaN;
  if (!Number.isFinite(speed) || speed < 0 ||
      !Number.isFinite(direction) || direction < 0 || direction > 360 ||
      !Number.isFinite(timestamp) || timestamp > now + 5_000) return null;
  return { speed, direction: direction % 360, timestamp };
}

// Average distinct observations over the trailing 30 seconds of station time.
class RollingWind {
  samples = [];
  direction = null;

  update(next) {
    const last = this.samples.at(-1);
    if (last && next.timestamp <= last.timestamp) return null;
    const cutoff = next.timestamp - 30_000;
    this.samples = this.samples.filter(sample => sample.timestamp > cutoff);
    if (!this.samples.length) this.direction = null;
    this.samples.push(next);

    let speedSum = 0;
    let east = 0;
    let north = 0;
    for (const { speed, direction } of this.samples) {
      const radians = direction * Math.PI / 180;
      speedSum += speed;
      east += speed * Math.sin(radians);
      north += speed * Math.cos(radians);
    }
    // Hold the last heading if the observations have no prevailing direction.
    if (Math.hypot(east, north) > speedSum * 0.05) {
      this.direction = (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
    }
    if (this.direction === null) this.direction = next.direction;
    return {
      speed: speedSum / this.samples.length,
      direction: this.direction,
      timestamp: next.timestamp
    };
  }
}

function destination([lng, lat], feet, degrees) {
  const rad = Math.PI / 180;
  const distance = feet * 0.0003048 / 6378.1;
  const bearing = degrees * rad;
  const latitude = lat * rad;
  const nextLat = Math.asin(Math.sin(latitude) * Math.cos(distance) +
      Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing));
  const nextLng = lng * rad + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude),
      Math.cos(distance) - Math.sin(latitude) * Math.sin(nextLat));
  return [nextLng / rad, nextLat / rad];
}

// Work backward from touchdown through the original three 300-foot legs.
// Meteorological direction increases clockwise from north and points into wind.
function patternCoordinates(target, speed, direction, forward, glide) {
  if (!target || forward <= speed || glide <= 0) return [];
  const feetPerMph = 300 * glide / forward;
  const final = destination(target, feetPerMph * (forward - speed), direction + 180);
  const base = destination(final, feetPerMph * Math.sqrt(forward ** 2 - speed ** 2), direction + 270);
  const downwind = destination(base, feetPerMph * (forward + speed), direction);
  return [target, final, base, downwind];
}
