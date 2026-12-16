# 3HPM Movie Marathon v0.1.1

Independent experimental Worker. Do not deploy over nuvio-library-api.
In Cloudflare Workers Builds, create a new Worker named nuvio-movie-marathon, connect this repository, select main, leave root directory at the repository root, leave build command empty and set deploy command to npx wrangler deploy.
Install the new Worker's /manifest.json URL in Nuvio. Enable next episode autoplay and let the first test clip finish naturally.
No secrets or bindings required. Does not access the library service. Playback is unverified.

Live manifest: https://nuvio-movie-marathon.the-geek.workers.dev/manifest.json
Version 0.1.1 uses the same short Big Buck Bunny sample for three distinct test episodes.
