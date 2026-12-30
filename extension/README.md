# Flowrite for Chrome

An experimental, local reading aid for Chrome desktop 116 and later. Flow Read selects exact source passages. Full Read preserves the captured text. The extension never rewrites the page.

## Build and load

Use Node.js 24 and npm.

```sh
cd extension
npm ci
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `extension/dist` directory. After rebuilding, use the extension's reload button on that page. Pin Flowrite to the toolbar if desired.

Click the toolbar action to read the current selection or article. Right-click a selection and choose **Read with Flowrite** to read it directly. The page context menu also offers article capture. The panel provides **Read article**, **Read selection** and local paste. Browser-internal pages, PDFs, canvas editors and cross-origin frames may be unavailable.

Switch between **Full Read** and **Flow Read**. Use **Go to source** to scroll to a mapped passage or **Full passage** to inspect its block in the panel. Enable **Highlight source on page** to show the selected ranges. **Clear** removes the capture and page highlights. A changed page invalidates its mapping and offers a refresh. Saved text remains available in the panel until cleared or navigated away.

To remove the extension, open `chrome://extensions` and choose **Remove**. This removes the unpacked extension's session state.

## Verify

```sh
npm run check
npx playwright install chromium
npm run test:browser
npm run evaluate
npm run audit
```

Browser tests use a temporary profile and a local HTTP fixture server. They require a Chromium build with unpacked extension support and the CDP `Extensions.triggerAction` command. To use an existing compatible Chrome for Testing binary, set `FLOWRITE_CHROME` to its absolute path. The browser tests exercise the real toolbar action and open the panel document in a tab for UI assertions. Native context-menu clicking and screen-reader behavior still need manual checks. See [the test report](TEST_REPORT.md).

## Design and privacy

- The service worker injects the content script only on an explicit action. No host permissions or automatic content scripts are declared.
- `activeTab`, `scripting`, `contextMenus` and `sidePanel` provide invocation and presentation. `storage` holds per-tab captures in Chrome session storage across worker suspension. Captures are cleared on tab navigation or close, explicit clear, and browser-session end.
- Captures are limited to 120,000 UTF-16 code units. Select a smaller passage or paste text if extraction fails. Extraction excludes common hidden, navigation and editable elements. It preserves text-node contents within blocks and inserts blank lines between blocks.
- The engine uses deterministic sentence and relationship patterns. It retains a complete short paragraph for decision signals and falls back to Full Read for distributed or conflicting signals. This is a heuristic and cannot prove semantic fidelity.
- DOM ranges stay in the content script. CSS Custom Highlights provide reversible styling without replacing host text. If mapping or highlighting fails, use Full passage in the panel.
- No external models, analytics, remote code or page-content uploads are included. Source URLs and text remain local to the browser session. Page content is rendered as text.

## Source layout

`src/engine` contains segmentation, ranking and exact-offset validation. `src/content` contains extraction, DOM mapping and reversible highlighting. `src/background` manages invocation and tab state. `src/panel` contains the accessible reader. `src/shared` defines message and capture types. Synthetic answer keys live in `tests/fixtures`.

The root protocol and static website remain independent of the extension build. Licensing and store distribution remain open decisions.
