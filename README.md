# 3HPM Movie Marathon v0.3.2

Unlisted test playlist generator: https://nuvio-movie-marathon.the-geek.workers.dev/

Deploy main with npx wrangler deploy. Wrangler provisions the SQLite Durable Object binding PLAYLISTS and migration v1. The existing /manifest.json remains the long-video autoplay proof of concept.

In Cloudflare Worker Settings > Variables and Secrets (runtime), configure:
- BUILDER_KEY (secret): random high-entropy URL-safe string of 32+ characters. It derives the storage encryption key only; users never enter it. Do not distribute it publicly or rotate it without migrating/deleting existing playlists.
- PROVIDER_HOSTS (text): comma-separated exact trusted provider hostnames, no scheme or path. Only authorized HTTPS Stremio-compatible movie stream providers are supported. Review each host before allowing it.

Open the builder, enter your own TMDB v3 API key (not the Read Access Token), name the playlist, search for movies, add 2–30 and reorder, enter the configured provider manifest ending in /manifest.json, then generate. Install the unique manifest URL in Nuvio. Save the separate deletion key. The browser offers deletion immediately after generation; later deletion uses DELETE on the manifest path with /delete replacing /manifest.json and X-Manage-Key containing the deletion key.

The TMDB key is sent to the Worker for search and metadata requests and is not persisted with the playlist. Review request logging before enabling it.

Each playlist is independent and immutable in this version; create a new one to reorder after installation. Provider URL is encrypted at rest with AES-GCM. Anyone holding the install URL can request metadata and playback links. Keep install URL, deletion key and provider credentials private. Cloudflare request logs and Nuvio sync may expose URLs to authorized operators; review retention. Public signup, abuse controls, retention/expiry and independent security review are not implemented. The frontend has no access gate; anyone who finds the URL can use it. Keep the server encryption secret private. Do not announce the site before abuse controls are implemented. No native TorBox Instant mapping or movie scrobbling yet. HTTPS direct streams only; IP-bound URLs and provider redirects may fail. Use only streams you are authorized to watch.

The previous /private/ path is preserved for legacy manual setup. No changes to the Nuvio Library Catalog repo. Live deployment, generator functionality and real-movie autoplay remain unverified.
