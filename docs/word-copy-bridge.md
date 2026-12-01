# نسخ الأسئلة من Word

Install the Word helper once, restart Word, then use **نسخ السؤال** from the Home ribbon. Select the question in Word, press the button, and paste into the question or answer field. The helper reads Word's original equation data and copies editable formulas, text, lists, tables, and embedded images. Conversion happens on the computer; selected content is not uploaded.

## Current scope

- Arabic task pane opened directly from a **نسخ السؤال** button on Word's Home ribbon.
- Text, common Office Math structures (fractions, scripts, roots, delimiters, sums/products/integrals, matrices), basic emphasis, paragraphs, and tables.
- Word images included in OOXML as embedded binary parts are converted to data images. The website editor stores pasted images in its normal question-asset flow.
- The app's existing paste handler converts `data-type="inline-math"` / `data-type="block-math"` with `data-latex` into editable equation nodes.
- Only the selected content is copied. Nothing is uploaded by this add-in.

## Local installation and removal

The Mac and Windows installers place the add-in page and its helper on the teacher's device. Word opens the page from `https://localhost:43871`; the website does not host it, and the helper listens only on the local computer. The installer registers the manifest for the current user and starts the helper at login. It installs a local certificate because Office add-ins require HTTPS.

On Mac, install `GhashamWordCopy-macOS.pkg`; remove it with `GhashamWordCopy-Remove-macOS.pkg`. On Windows, run `windows/publish/GhashamWordCopyHost.exe` and choose **Yes** to install or **No** to remove. Restart Word after either action. Full build and user instructions are in `installers/word-copy-bridge/README.md`.

The page loads Microsoft's Office.js library from Microsoft's CDN, which Word requires. The add-in itself sends no document content to the platform or another service. The installers are unsigned development packages and can show operating-system security warnings; sign and notarize them before broad distribution.

## Limits to check against real documents

Word selection OOXML package details vary across Word builds. In particular, floating shapes and linked images may not be embedded as image binary parts in the selected package. Verify representative documents in the target Word version before relying on the copied result.
