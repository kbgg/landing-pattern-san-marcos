# Canopy Coach · San Marcos

A browser-only fork of [kbgg/landing-pattern](https://github.com/kbgg/landing-pattern) using the on-field wind feed at Skydive Spaceland San Marcos. Tap the map to place a target. Adjust canopy glide ratio and forward speed to explore the original three-leg model.

Live mode follows the instantaneous speed in mph and wind-from bearing in degrees shown on the [Spaceland clock](https://sanmarcosclock.skydivespaceland.com/). The shared Socket.IO 2.x server broadcasts several locations. This page reads only the SSM record, uses its observation timestamp, and suspends the live pattern on disconnect, invalid data, or observations over two minutes old. Switch off **Use live winds** for manual scenarios.

The model assumes uniform surface wind throughout three 300-foot legs and an into-wind final. The actual load direction, winds aloft, gusts, traffic and turning losses can differ. Use the drop zone briefing for the jump.

## GitHub Pages

Push these files to a repository with index.html at the root. Under **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, **main**, **/(root)**. All local asset paths work under a project subdirectory. No build step, server or weather credentials are needed. The satellite map uses the upstream public Mapbox token and style. If you restrict the token by origin, include your Pages domain.

For local use, run `python3 -m http.server 3000` in this directory and open http://localhost:3000.
