# Flowrite for Chrome

An experimental reading aid for Chrome desktop. Flow Read selects exact source passages. Full Read preserves the captured text. The extension never rewrites the page.

## Build and load

Use Node.js 24 and npm.

```sh
cd extension
npm ci
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `extension/dist`. After rebuilding, use the extension's reload button on that page. Pin Flowrite to the toolbar if desired.

Click the toolbar action to read the current selection or article. Right-click a selection and choose **Read with Flowrite** to read it directly. The page context menu also offers article capture. The panel provides **Read article**, **Read selection** and local paste. Browser-internal pages, PDFs, canvas editors and cross-origin frames may be unavailable.

Switch between **Full Read** and **Flow Read**. Use **Go to source** to scroll to a mapped passage or **Full passage** to inspect its block in the panel. Enable **Highlight source on page** to show the selected ranges. **Clear** removes the capture and page highlights. A changed page invalidates its mapping and offers a refresh. Saved text remains available in the panel until cleared or navigated away.

## Use local AI

Open **Local AI** in the panel after capturing text.

- **Chrome AI** uses the browser's built-in Prompt API when available. If Chrome needs its model, the button says **Download and use Chrome AI**. Chrome controls its model download and hardware eligibility. Flowrite declares English output and shows session startup and streaming analysis progress when supported. Flowrite creates a fresh session for each analysis and destroys it afterwards.
- **WebGPU** uses a pinned Qwen2.5 0.5B model through WebLLM. It requires a WebGPU adapter with `shader-f16`. The button requests optional access to the Hugging Face download hosts and downloads approximately 290 MB of model data on first use. The WebGPU runtime is bundled with the extension and checked against its SHA-256 at build time. Model data can remain in Chrome's extension cache. Use **Remove WebGPU model and access** to remove it and revoke the optional permissions.
- The status box shows the current phase, reported progress and elapsed time. Chrome may take several minutes to download its model. If Chrome reports its model available but cannot open a session within 60 seconds, Flowrite offers a retry. After 15 seconds without an update, the panel explains that loading may still be in progress. After five minutes without progress, Flowrite stops the attempt and offers a retry.
- **Cancel analysis** stops an active request. When a model is unavailable, permission is declined or analysis fails, the existing reading path stays available. No cloud inference fallback is used.

AI analysis is explicitly requested per capture. It is limited to 12,000 UTF-16 code units and 100 sentences. WebGPU also limits the serialized prompt to 6,500 code units. Select a smaller passage if needed. A model returns sentence IDs, never replacement prose. The worker validates the IDs and reconstructs exact source offsets. Decision signals trigger the deterministic safety rules, which can retain a full paragraph or fall back to Full Read. Ambiguous selections and dependent sentences without their context also fall back. These checks cannot prove semantic fidelity.

To remove the extension, open `chrome://extensions` and choose **Remove**.

## Verify

```sh
npm run check
npx playwright install chromium
npm run test:browser
npm run evaluate
npm run audit
```

Browser tests use a temporary profile and local HTTP fixture server. They require Chromium with unpacked extension support and `Extensions.triggerAction`. To use an existing compatible Chrome for Testing binary, set `FLOWRITE_CHROME` to its absolute path. Tests exercise the real toolbar action, open the panel document in a tab, simulate the Chrome AI API and start the bundled WebGPU worker. Real model inference needs eligible hardware and a downloaded model. To verify it, load the extension, capture a synthetic passage, run each available provider, check the selected source and try a multi-paragraph conditional decision. Check cancellation and model removal. See [the test report](TEST_REPORT.md).

## Privacy and architecture

- The service worker injects the content script only on explicit action. There are no automatic content scripts or mandatory host permissions. Optional host access is requested only for WebGPU model downloads.
- Per-tab captures live in Chrome session storage across worker suspension. They are cleared on tab navigation or close, explicit clear and browser-session end. Extraction excludes common hidden, navigation and editable elements and inserts blank lines between blocks.
- Chrome AI and WebGPU receive source text locally. The optional WebGPU download contacts Hugging Face and its listed download hosts for model files. Page text and URLs are not included in download requests. There is no analytics or cloud inference integration.
- The extension bundles the WebGPU runtime and JavaScript. Its content security policy restricts scripts to extension files and network connections to the listed model download hosts. WebLLM's default remote-code catalog is disabled at build time. Third-party notices live in `assets/licenses`.
- DOM ranges remain in the content script. CSS Custom Highlights provide reversible styling without replacing host text. Use Full passage when mapping fails.
- Captures up to 120,000 UTF-16 code units remain available for Full Read and heuristic selection. Page content is rendered as text.

`src/ai` contains provider adapters, prompts and model-output validation. `src/engine` contains deterministic segmentation, ranking and offset checks. `src/content` contains extraction and DOM mapping. `src/background` manages invocation and tab state. `src/panel` contains the reader. Synthetic answer keys live in `tests/fixtures`.

The root protocol and static website remain independent of the extension. Project licensing and store distribution remain open decisions.
