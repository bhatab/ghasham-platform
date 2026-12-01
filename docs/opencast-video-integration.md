# OpenCast video integration

## Application path

- Lesson videos keep their provider (`youtube` or `opencast`), OpenCast event ID, processing status, processed duration, streaming flavor, and approval timestamp.
- Administrators can register an existing OpenCast event from **Admin → Explanations**. The video remains unavailable until OpenCast reports processing completion and an administrator approves it.
- `POST /api/webhooks/opencast` accepts an authenticated workflow notice. Map OpenCast's completed/failed workflow transitions to the payload fields `eventId`, `status`, `durationSeconds`, and `streamingFlavor`. Set `OPENCAST_WEBHOOK_SECRET` to a long random secret and configure the workflow to send it as a bearer token.
- Playback is authorized against the student's active course enrollment for every playback URL request. The application calls the private OpenCast Search API and returns only HMAC-signed gateway URLs. The browser never receives direct OpenCast media URLs or API credentials.
- Video durations are stored when the processing notice arrives. Question explanations can reference an approved lesson video and a start/end range, so several explanations reuse the same encoded asset.
- The Shaka-based player exposes play/pause, seeking, volume, speed, adaptive/manual quality, keyboard controls, fullscreen, and browser Picture-in-Picture. Captions are disabled pending a confirmed Arabic/English caption workflow.

## Runtime configuration

Configure these variables on the web application container, not in `NEXT_PUBLIC_*` variables:

```dotenv
OPENCAST_API_URL=http://opencast-admin:8080
OPENCAST_API_USERNAME=<private OpenCast service account>
OPENCAST_API_PASSWORD=<secret>
OPENCAST_WEBHOOK_SECRET=<independent-random-secret>
OPENCAST_MEDIA_ORIGINS=http://opencast-presentation:8080
HLS_GATEWAY_URL=https://stream.example.com
HLS_GATEWAY_PUBLIC_URL=https://stream.example.com
HLS_GATEWAY_SECRET=<independent 32-byte-or-longer random secret>
HLS_UPSTREAM_ORIGINS=http://opencast-presentation:8080
HLS_ALLOWED_ORIGINS=https://ghasham.example.com
```

`OPENCAST_API_URL`, `OPENCAST_MEDIA_ORIGINS`, and `HLS_UPSTREAM_ORIGINS` are private Docker-network addresses. Only `HLS_GATEWAY_URL` is a browser-reachable address. The gateway validates a one-hour HMAC grant, allowlists upstream origins, supports byte ranges, and signs every referenced playlist segment/key/map. Its CORS allowlist must exactly match the website origin. Keep the HLS secret identical in the web and gateway containers and rotate it only as a coordinated deployment.

## OpenCast deployment

`media/compose.qa.yaml` runs a disposable OpenCast all-in-one and OpenSearch for QA. `media/compose.yaml` runs the distributed 21.0 admin/presentation/worker layout with MariaDB, OpenSearch, shared persistent media storage, and the private HLS gateway boundary. In production, the media domain should route only to the gateway; route the Admin UI through Cloudflare Zero Trust. The local stack binds admin/presentation UIs only to Windows loopback. Before real course rollout, replace the local admin API account with a least-privileged service account and validate token renewal, authorization revocation, and HLS segment/key access against a real processed event.

## Status flow

`uploaded` → `processing` → `waiting_approval` → `ready`

`failed` is terminal until the event is reprocessed and reports a successful workflow. Re-registering an event through the admin form resets its state to `uploaded` and clears previous processing and approval metadata.

## Watermark and Picture-in-Picture

The moving name/phone watermark is rendered by the webpage over the video. Browser-native Picture-in-Picture normally displays the video element alone, so the webpage watermark may not appear in the PiP window. This is a deterrent, not DRM: the browser must receive playable media and cannot prevent screen recording or extraction by a determined authorized viewer.
