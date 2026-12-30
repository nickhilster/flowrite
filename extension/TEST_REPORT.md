# Local release-candidate review

## Verification

The local build passed TypeScript checking, 22 Node tests, the unpacked Chromium integration test, and the package audit. Reproduce with the commands in [README.md](README.md). Browser verification used Chrome for Testing 159 in headless mode with a temporary profile.

The browser test uses a simulated Chrome AI API for model selection and starts the bundled WebGPU worker under the extension CSP. The browser test invokes the real toolbar action through CDP, captures an article and an inline-formatted Unicode selection, switches modes with the keyboard, checks exact captured text, toggles highlights, navigates to a passage, clears the session, changes the source DOM, follows a link and checks restricted-page paste fallback. It checks a 360-pixel panel at 200% CSS zoom and emulates reduced motion. The panel document is opened in a tab for UI assertions. Native context-menu selection, actual side-panel visual layout, browser zoom and screen-reader interaction were not manually verified.

An initial browser test failed because a panel opened as a tab was rejected by the worker's sender check. The check now accepts the extension's own origin and rejects web-page senders. A later test attempted to close the already-open paste disclosure. The test was corrected and the full browser run passed. A heading test initially used overlapping synthetic blocks; the fixture was corrected to use a valid heading and paragraph.

## Download feedback regression

The earlier UI disabled the provider buttons during initialization, placed progress inside the Local AI disclosure and did not handle a worker that failed to start. Chrome can also wait for a model download without emitting an immediate progress event. The panel now shows a prominent phase, elapsed time, an idle hint and cancellation. A five-minute no-progress watchdog releases a stalled attempt. WebGPU worker errors reject immediately.

The browser test simulates a download reporting 25% and then hanging, cancels it and successfully retries with a simulated model. Unit tests cover cancellation and the idle watchdog. The reported user's exact provider and download state were unavailable, so this fixes the observable feedback and recovery gaps without establishing the original download's cause.

## Chrome session warning and inference feedback

A Chrome extension warning reported a missing output language. Availability checks and session creation now both declare English output. Chrome inference uses a streaming response when supported and reports session startup and received-character counts. The separate context measurement call was removed to avoid an additional potentially slow model operation. Context overflow still rejects the result.

The warning does not establish the cause of the reported hang. Tests cover language options, streaming, cancellation and fallback using simulated APIs. Real Chrome inference remains unverified on this host.

## Chrome session startup follow-up

Chrome creation now runs synchronously in the click handler. If Chrome reports the model available, startup is limited to 60 seconds without a download event. A timeout reports the failure and releases any late session. Downloading models retain the longer inactivity watchdog.

The browser test simulates a click-sensitive Chrome API. A unit test covers a never-resolving session. The Chrome browser tool could not inspect the extension side panel or the internal model-status page, so the user's live session state and actual root cause remain unverified.

## Local AI evidence

Unit tests cover exact sentence-ID mapping, malformed or reordered IDs, distributed decisions, dependent sentences, size limits and Chrome session cleanup. The browser test verifies the simulated Chrome AI result reaches the panel and remains navigable.

On the test host, Chrome exposed the Prompt API with availability `unavailable`. The software WebGPU adapter lacked `shader-f16`. Real Chrome AI and Qwen inference were therefore not tested. Model download, GPU execution, output quality, permission prompts and cache removal require a compatible device. The bundled worker did start successfully. No claim of model quality is made.

## Fidelity proxy

The following results cover the deterministic engine. The answer keys in `tests/fixtures/cases.json` were written before running the engine. The following output comes from `npm run evaluate`. Missing phrases in fallback cases are expected because no path is shown. Full Read retains the complete capture.

| Case | Result | Path words / source words | Condition phrases absent |
| --- | --- | ---: | --- |
| meeting room | Full Read fallback | 0 / 40 | 2 of 2 |
| export trial | Full Read fallback | 0 / 44 | 3 of 3 |
| pilot expansion | Full Read fallback | 0 / 59 | 5 of 5 |
| after-hours bookings | Full Read fallback | 0 / 75 | 4 of 4 |
| regional update | Extracted | 20 / 20 | 0 |
| dense decision | Extracted | 42 / 42 | 0 |
| assistant prohibition | Extracted | 19 / 19 | 0 |
| explanation uncertainty | Full Read fallback | 0 / 17 | 2 of 2 |
| conflicting authority | Full Read fallback | 0 / 17 | 2 of 2 |
| short explanation | Extracted | 11 / 18 | 0 |

### Strip

Review of the four extracted paths found the regional gate, all dense-decision conditions and the prohibition intact. The short explanation retains its causal sentence. No false authorization was identified in this fixture set. The six fallback cases expose the full source and make no extracted authorization. Phrase checks and this small review cannot establish safety for arbitrary text.

### Naturalness

The source remains unchanged. Exact-slice checks and the browser Full Read comparison verify capture preservation. No reader ratings were collected, and the extension does not assess the quality of the source prose.

### Attention

The short explanation selects a causal relationship. The three extracted decision cases retain their whole paragraph, so they provide little compression. The multi-paragraph decision cases use Full Read. No reader ratings or timing measurements were collected.

## Privacy and package review

`npm run audit` builds and checks the packaged files, declared permissions, the bundled WASM hash, restricted CSP and absence of the remote-code model catalog. WebLLM includes network APIs for model downloads. The browser test records page requests and checks that they stay on the local fixture origin. Static checks and this test do not constitute a full security audit.

## Known limitations

- Actual on-device model quality and download behavior remain unverified on compatible hardware. WebGPU downloads require optional host access and approximately 290 MB of storage.
- The local heuristic is intentionally conservative and often chooses Full Read. Implicit conditions and unusual wording can still escape pattern detection.
- Article detection is approximate. Hidden content, complex layouts, shadow DOM, frames, PDFs and canvas editors may need selection or paste.
- Any observed page mutation can invalidate a capture, including unrelated dynamic widgets. Refresh explicitly to remap.
- CSS Custom Highlights depend on browser support and page styling. Panel-only reading remains available.
- Human Strip, Naturalness, Attention, referral-findability and reading-speed studies remain unrun. No comprehension or speed gain is established.
- No Chrome Web Store submission, production deployment or protocol change is included.
