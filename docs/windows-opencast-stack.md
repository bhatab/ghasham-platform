# Local Windows stack: Ghasham + protected OpenCast HLS

This is a local integration stack for the Windows PC, using the repository's existing Ghasham MariaDB/Redis bootstrap and the official distributed OpenCast 21.0 layout (admin, presentation, worker, MariaDB, OpenSearch). Keep Docker/Container Desktop's data on its WSL2/Linux volume; do not bind-mount the media repository onto NTFS.

## Network boundaries

- `ghasham-media-private` is the private Docker bridge shared by the app, the HLS gateway, and OpenCast. No OpenCast database, search, worker, or presentation port is published to Windows.
- OpenCast Admin and the presentation UI are published only on `127.0.0.1:8080` and `127.0.0.1:8081` for local administration/ingest. They are not reachable from another device or the public internet.
- The gateway is published only on `127.0.0.1:8090` by default. It accepts only HMAC-signed, expiring URLs issued by the platform playback API, checks upstream origins against an allowlist, streams byte ranges, and rewrites HLS playlists so each segment/key/variant remains inside the gateway.
- The browser receives the gateway URL only. It never receives an OpenCast API credential or direct presentation URL. The platform checks course enrollment before issuing a gateway grant.
- Gateway grants currently expire after one hour. Existing grants remain usable until expiry if a course is deactivated; this is a bounded bearer-token window, not DRM.
- For public hosting, keep the Opencast nodes on a private network, place Admin behind Cloudflare Zero Trust, and expose only the HLS gateway through Caddy at the media domain. Do not reuse the local loopback port mappings as public-server firewall rules.

## Windows prerequisites

1. Install Container Desktop with its Docker-compatible Engine and Docker Compose v2.
2. Enable its WSL2/Linux container backend. Allocate roughly 9–10 GB RAM and at least 40 GB disk to the backend; the first build and image pulls need substantial temporary space.
3. Install Git for Windows and PowerShell 7 (Windows PowerShell 5.1 can work, but PowerShell 7 is recommended).
4. Clone the current Ghasham repository and check out the code revision containing these files. Open PowerShell in the repository root.
5. No Ethernet cable or VM-to-host bridge is required. Docker's virtual bridge connects the containers. The browser on the same Windows PC uses `localhost`.

## First run

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\windows\prepare.ps1
.\scripts\windows\start.ps1
```

`prepare.ps1` writes a local ignored `.env` and generates fresh OpenCast database, admin, digest, webhook, and HLS signing secrets. The OpenCast admin password is saved locally in the ignored `.opencast-admin-password` file; display it only when you need to sign in with `Get-Content .opencast-admin-password`. It is also used for the platform's private API connection.

Open:

- Ghasham: http://localhost:3000
- OpenCast Admin: http://localhost:8080
- HLS gateway health: http://localhost:8090/health

The first startup downloads several large images and may take a while. OpenCast may take a few minutes to finish starting after its containers are created.

## Populate a throwaway demo platform

Run this only on a fresh local volume:

```powershell
.\scripts\windows\seed-demo.ps1
```

It creates synthetic users, courses, books, lessons, questions, and exams in the local MariaDB. It refuses to seed a non-empty database. The admin phone and password are entered interactively; don't reuse real student data or production credentials.

Generate a short sample video and copy it out of the worker:

```powershell
.\scripts\windows\create-sample-video.ps1
```

Then sign in to OpenCast Admin at `http://localhost:8080`, ingest `media\samples\ghasham-demo.mp4`, and wait for processing. In the Ghasham admin panel, register that event for a lesson, approve it when ready, and activate that lesson's course for the demo student. Playback should load HLS from `http://localhost:8090`, not directly from OpenCast.

The presentation node's browser-facing address is `http://localhost:8081`; Docker-only names such as `opencast-presentation` must never appear in a URL opened by the Windows browser. If this address setting changes, events already processed by OpenCast can retain the old host in their media package. Reprocess/re-publish those events, or ingest a fresh test event, after changing the setting. Keep the existing Docker volumes; do not reset the stack to fix a URL.

## Routine commands

```powershell
# View status
 docker compose --env-file .env --project-name ghasham -f compose.yaml ps
 docker compose --env-file .env --project-name ghasham -f media/compose.yaml ps

# Follow logs
 docker compose --env-file .env --project-name ghasham -f media/compose.yaml logs -f opencast-admin opencast-presentation opencast-worker
 docker compose --env-file .env --project-name ghasham -f compose.yaml logs -f ghasham hls-gateway

# Stop without deleting data
.\scripts\windows\stop.ps1

# Start again
.\scripts\windows\start.ps1
```

`stop.ps1` preserves MariaDB, OpenSearch, uploaded media, and Ghasham data volumes. Do not run `docker compose down -v` unless you intend to permanently remove the local data.

## Phone testing on the same Wi-Fi (optional)

By default, only the Windows PC can open these ports. To test on a phone, set the PC's private LAN address consistently in `.env`:

- `NEXT_PUBLIC_SITE_URL=http://<PC-LAN-IP>:3000`
- `HLS_GATEWAY_URL=http://<PC-LAN-IP>:8090`
- `HLS_GATEWAY_PUBLIC_URL=http://<PC-LAN-IP>:8090`
- `HLS_ALLOWED_ORIGINS=http://<PC-LAN-IP>:3000`
- `HLS_GATEWAY_BIND_ADDRESS=0.0.0.0`
- `GHASHAM_HTTP_PORT=3000` (published on all interfaces by the existing platform compose)

Then rebuild with `docker compose --env-file .env --project-name ghasham -f compose.yaml up --build -d`. Allow inbound TCP 3000 and 8090 only on Windows' Private network profile. Keep OpenCast Admin on loopback. This is unencrypted local-LAN testing; don't use it over an untrusted network.

## What this stack does not claim

This is a reproducible local integration environment, not a production deployment. The OpenCast compose is pinned to the upstream 21.0 distribution layout, while production still needs host-specific HTTPS, Caddy/Cloudflare routing, Zero Trust, firewall rules, monitored storage, and a reviewed backup/restore procedure. The application database/Redis are still bundled inside the Ghasham container's existing persistent volume; they have not yet been extracted into separate services. The gateway gives HLS access control at the platform boundary but cannot prevent screen recording or an authorized viewer from capturing decoded media.
