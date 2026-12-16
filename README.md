# 3HPM Movie Marathon v0.2.0

Experimental standalone Nuvio add-on. The public /manifest.json retains the validated long-video autoplay test.

## Private movie queue

Deploy the existing repository main branch to the nuvio-movie-marathon Worker. In Cloudflare Worker Settings > Variables and Secrets, add these runtime bindings as secrets (not build variables):

- MARATHON_KEY: a unique random URL-safe secret, at least 32 characters (letters, digits, underscore, hyphen).
- STREAM_PROVIDER_MANIFEST: your authorized HTTPS Stremio-compatible movie stream add-on manifest URL, ending in /manifest.json without a query or fragment.
- MOVIE_QUEUE_JSON: ordered JSON array of 2–50 movies, each with imdbId and title; optional HTTPS thumbnail.

Example queue (use only streams you are authorized to watch):

    [{"imdbId":"tt0078748","title":"Alien"},{"imdbId":"tt0090605","title":"Aliens"}]

Install https://nuvio-movie-marathon.the-geek.workers.dev/private/YOUR_KEY/manifest.json in Nuvio. Do not share this bearer URL, provider URL, secrets or screenshots containing them. Anyone holding the private manifest key can request the configured queue and playback links. Cloudflare request logs and Nuvio sync may contain the private URL; review access and retention before enabling logging. Rotate the key if exposed.

The Worker maps virtual episodes to movie IMDb IDs and requests /stream/movie/ID.json from the configured provider. Only direct HTTPS stream URLs are returned; provider behavior hints are retained, with namespaced binge groups. IP-bound streams, redirects on the provider API, unsupported stream types and providers requiring extra authentication may not work. Movie scrobbling is not implemented. This is a single private queue, not a public playlist builder. Changing the queue changes its virtual series ID.

The public long-video test is unaffected by secrets. Real movie playback and deployment of v0.2.0 are not yet verified.
