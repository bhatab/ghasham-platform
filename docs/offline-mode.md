# Student offline mode

## Student flow

- A signed-in student opens **Offline mode** from the account menu.
- The setup screen estimates the total book and question download size, reports browser-reported storage, and recommends a storage preference. Browser storage estimates are not the device's complete free-disk measurement.
- Enabling the feature downloads the active course's books. The student chooses question sets by section and can later check for version updates.
- Question updates are stored encrypted first. The installed version list is switched only after every batch has been saved, so an interrupted update leaves the previous set selected.
- Books open from the encrypted local copy on the existing Books page. Video explanations remain marked as coming soon. The leaderboard and server-backed tools require a connection; the study timer and weighted-grade tool shell are cached for offline use.
- Offline exams can be started only from question sets installed on this device. Only unfinished local attempts are available offline. Offline-created exams appear in cloud history after successful synchronization.

## Data integrity and access

- Answers are written to IndexedDB before the UI confirms a selection. The encrypted attempt snapshot and append-only answer event are written in one IndexedDB transaction.
- A completed attempt stays encrypted locally until the server returns a committed exam ID. Network errors retain the record for retry.
- The server uses a unique offline attempt ID, validates course access and current question membership inside a serializable transaction, and calculates the score from server-side answer keys. Retries return the same cloud exam instead of creating another.
- Local offline content is encrypted with AES-GCM using a non-extractable Web Crypto key stored in the same browser profile. This makes casual file inspection harder; it is not DRM and cannot protect against malicious same-origin code or a user who can run code in the logged-in browser.
- Local state is bound to the signed-in user ID. A different account on the same browser cannot view or overwrite the other account's offline attempts. The data is preserved when that mismatch is detected.
- Browser storage can still be removed by the user, browser settings, device loss, or a browser that declines persistent storage. Offline mode requests persistent storage but cannot guarantee that a browser will grant it.

## Deployment and verification

- Apply the additive Prisma migration `20261130100000_offline_exam_attempts` before deploying code that synchronizes offline exams.
- The app registers `public/service-worker.js` for signed-in students and caches private page shells. Logout asks the worker to purge those shells; offline question and exam records remain on-device.
- Before production rollout, test on a staging account and the target browsers: enable offline mode, interrupt each download, answer and navigate an offline exam, reload/close the tab, complete offline, retry sync across a lost response, and confirm exactly one cloud exam with every answer preserved. Also verify account switching, logout, browser storage cleanup, and migration against a copy of production data.
- The focused source-level integrity tests are in `tests/offline-mode-integrity.test.ts`. A live database/browser interruption test is still required before production use.
