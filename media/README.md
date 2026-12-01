# Local Opencast QA

`compose.qa.yaml` is a disposable integration environment based on the
Opencast project's all-in-one H2 example, pinned to Opencast 21.0. It keeps
media and search indexes in named volumes across container restarts. It is not
the production media stack or an authorization boundary.

Create a private `.env` in this directory with `OPENCAST_SERVER_URL`,
`OPENCAST_BIND_ADDRESS`, `OPENCAST_ADMIN_PASS`, and `OPENCAST_DIGEST_PASS`.
The bind address should be the UTM guest's private IP. Use independent random
passwords. Then run `docker compose -f compose.qa.yaml up -d --build`.

Do not point real student accounts at this stack. The platform's playback API
checks course enrollment, but this QA stack does not protect Opencast's HLS
manifests and segments with the planned media authorization gateway. Validate
that gateway and URL expiry before using Opencast for real course videos.
