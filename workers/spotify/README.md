# spotify-now Worker

Serves Now Playing, Recently Played and Top Tracks (last ~4 weeks) as JSON for the Vibe view.

## Setup (once)

1. **Spotify app:** at <https://developer.spotify.com/dashboard>, create an app (Web API).
   Add this Redirect URI: `https://spotify-now.balaydy069.workers.dev/callback`
2. **Deploy with setup mode on** (`SETUP_MODE = "1"` in `wrangler.toml`):
   ```sh
   cd workers/spotify
   npx wrangler secret put SPOTIFY_CLIENT_ID
   npx wrangler secret put SPOTIFY_CLIENT_SECRET
   npx wrangler deploy
   ```
3. **Get the refresh token:** open `https://spotify-now.balaydy069.workers.dev/login`, approve, and copy the token shown.
   ```sh
   npx wrangler secret put SPOTIFY_REFRESH_TOKEN
   ```
4. **Lock it down:** delete the `[vars]` / `SETUP_MODE` lines from `wrangler.toml`, then `npx wrangler deploy` again.

Check it: `https://spotify-now.balaydy069.workers.dev/` should return JSON.

If the Worker lives at a different URL, update `SP_WORKER_URL` in `scripts/render.js`.
