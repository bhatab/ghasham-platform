# HLS authorization gateway

The web server signs a short-lived grant only after checking the student's active course enrollment. This small Node service verifies the HMAC, expiry and upstream origin before proxying. HLS child URIs, including `URI="..."` key/map/playlist attributes, are rewritten into separately signed gateway URLs. Byte-range requests are passed through for seeking and MP4 download.

The gateway is not an identity provider. Its security relies on the HMAC secret remaining private between the Ghasham server and gateway, the grant expiry, and the gateway's upstream-origin allowlist. Student grants are bearer URLs and remain usable until they expire. Never publish the OpenCast presentation node or its storage directly.

Teacher-only grants carry the assigned course and subject. Set `HLS_TEACHER_AUTH_URL` to the web server's internal `/api/media/teacher-grant` endpoint. The gateway calls it before every playlist, segment, or MP4 request and fails closed if the assignment is revoked or the web server cannot verify it. The Compose service configures this URL automatically.
