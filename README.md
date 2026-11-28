# Canopy Coach · San Marcos

A browser-only fork of [kbgg/landing-pattern](https://github.com/kbgg/landing-pattern) using the on-field wind feed at Skydive Spaceland San Marcos. The map opens on the default bullseye (29.769490° N, 97.770892° W), estimated from the supplied aerial screenshot. Tap anywhere to move the target. The canopy model uses the original defaults of 25 mph forward speed and a 2.5:1 glide ratio.

The map updates from the [Spaceland clock](https://sanmarcosclock.skydivespaceland.com/). It averages speed over distinct San Marcos observations in the last 30 seconds of station time. It averages wind-from bearings as speed-weighted compass vectors so 359° and 1° average to north. When opposing winds nearly cancel, it holds the previous bearing. The first valid sample draws immediately while the window fills. The map starts dimmed with “Loading wind data...” until the station reports. Once the newest valid observation is more than one minute old, the pattern clears and “Wind data stale...” appears. A fresh observation restores the pattern at the selected target. Reconnects and repeat broadcasts use the original observation time.

The model assumes uniform surface wind throughout three 300-foot legs and an into-wind final. The actual load direction, winds aloft, gusts, traffic and turning losses can differ. Use the drop zone briefing for the jump.

## GitHub Pages

Push these files to a repository with index.html at the root. Under **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, **main**, **/(root)**. All local asset paths work under a project subdirectory. No build step, server or weather credentials are needed. The satellite map uses the upstream public Mapbox token and style. If you restrict the token by origin, include your Pages domain.

For local use, run `python3 -m http.server 3000` in this directory and open http://localhost:3000.
