# OpenCast video integration

## Application path

- Lesson videos keep their provider (`youtube` or `opencast`), OpenCast event ID, processing status, processed duration, streaming flavor, and approval timestamp.
- Administrators can register an existing OpenCast event from **Admin → Explanations**. The video remains unavailable until OpenCast reports processing completion and an administrator approves it.
- `POST /api/webhooks/opencast` accepts an authenticated workflow notice. Map OpenCast's completed/failed workflow transitions to the payload fields `eventId`, `status`, `durationSeconds`, and `streamingFlavor`. Set `OPENCAST_WEBHOOK_SECRET` to a long random secret and configure the workflow to send it as a bearer token.
- Playback is authorized against the student's active course enrollment for every playback URL request. The application makes the authenticated OpenCast Search API request and returns only signed media URLs whose origins appear in `OPENCAST_MEDIA_ORIGINS`.
- Video durations are stored when the processing notice arrives. Question explanations can reference an approved lesson video and a start/end range, so several explanations reuse the same encoded asset.
- The Shaka-based player exposes play/pause, seeking, volume, speed, adaptive/manual quality, keyboard controls, fullscreen, and browser Picture-in-Picture. Captions are disabled pending a confirmed Arabic/English caption workflow.

## Runtime configuration

Configure these variables on the web application container, not in `NEXT_PUBLIC_*` variables:

```dotenv
OPENCAST_API_URL=https://private-opencast-api.example
OPENCAST_API_USERNAME=ghasham-playback
OPENCAST_API_PASSWORD=<secret>
OPENCAST_WEBHOOK_SECRET=<independent-random-secret>
OPENCAST_MEDIA_ORIGINS=https://media.example
```

The API URL should reach the private management API. The media origin is the public origin students' browsers can reach. `OPENCAST_MEDIA_ORIGINS` is also used to build the platform's Content Security Policy, so put it in the Compose `.env` file before building the web image; changing it requires rebuilding that image. Configure OpenCast delivery security and URL signing so playback assets cannot be fetched as unrestricted public files. Configure CORS for the platform origin, including manifests and all media segments. A signed URL can be copied by an authorized user until it expires, so use a short signing lifetime and test manifest/segment URL expiry together.

## OpenCast deployment

`media/compose.qa.yaml` runs a pinned OpenCast all-in-one and OpenSearch for local UTM testing. Its H2 database is for disposable integration tests only. The production media stack still needs separate admin, presentation, and worker services, a durable database, and protected storage. Do not expose the QA management API publicly or use its unrestricted static media endpoint for student playback. Before serving real videos, configure and test signing and verification on every playback resource, short expiry and renewal, course revocation, and the media authorization gateway.

## Status flow

`uploaded` → `processing` → `waiting_approval` → `ready`

`failed` is terminal until the event is reprocessed and reports a successful workflow. Re-registering an event through the admin form resets its state to `uploaded` and clears previous processing and approval metadata.

## Watermark and Picture-in-Picture

The moving name/phone watermark is rendered by the webpage over the video. Browser-native Picture-in-Picture normally displays the video element alone, so the webpage watermark may not appear in the PiP window. This is a deterrent, not DRM: the browser must receive playable media and cannot prevent screen recording or extraction by a determined authorized viewer.
