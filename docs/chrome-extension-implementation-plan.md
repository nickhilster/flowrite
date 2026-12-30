# Flowrite Chrome extension implementation plan

**Status** Implemented locally for review. See the [test report](../extension/TEST_REPORT.md) for verified coverage and remaining manual checks.
**Spec** [Chrome extension specification](chrome-extension-spec.md)  
**Protocol** [Flowrite](../FLOWRITE_PROTOCOL.md)

## Build objective

Deliver an unpacked Chrome extension that readers can invoke on a supported article or selected passage. It provides a local, extractive Flow Read path, full source access and reversible page highlights. Build and evaluate this before adding writing, external models or store distribution.

## Suggested layout

```text
extension/
  manifest.json
  src/
    background/       service worker, menus, tab lifecycle
    content/          capture, DOM mapping, highlights
    engine/           segmentation, ranking, validation
    panel/             side panel UI and state
    shared/            message schemas and types
  tests/
    fixtures/          synthetic source and answer keys
    unit/              engine and message tests
    browser/           extension integration tests
  README.md            install, build and test instructions
```

Use TypeScript and a small bundler if needed for shared modules. Emit locally bundled JavaScript and static assets. Choose the test runner and build tool after checking the repository for existing tooling. Keep the static site and canonical protocol independent.

## Milestone 1 — Extension shell

- [x] Create MV3 manifest, toolbar action, context menu, side panel and service worker.
- [x] Request only the permissions in the spec. Open the panel from a supported user gesture. Handle unavailable tabs and restricted pages.
- [x] Define typed, runtime-validated messages and capture IDs. Add tab navigation and close cleanup.
- [x] Document local build and unpacked installation.

**Verify** Load the unpacked build. Invoke both entry points. Confirm there is no injection before invocation and no broad host permission.

## Milestone 2 — Capture and full reading

- [x] Capture selected text and its source ranges where available.
- [x] Add conservative article extraction with block boundaries, excluding editable and hidden content. Preview scope and offer selection or paste on failure.
- [x] Set a documented capture-size limit and explain how to retry with a smaller passage.
- [x] Render the exact capture in Full Read using text nodes. Preserve source order and headings. Hold state per tab and clear it on navigation or reset.

**Verify** Test inline formatting, multiple text nodes, Unicode, long pages, empty selections, dynamic pages and restricted pages. Check that full text survives mode changes unchanged.

## Milestone 3 — Local Flow layer

- [x] Implement pure segmentation and ranking functions with stable UTF-16 offsets.
- [x] Prefer decisions, claims and relationships. Expand spans to include adjacent conditions and uncertainty. Avoid fixed density quotas.
- [x] Detect possible distributed conditions or conflicts and offer a full-passage cue or Full Read. Make uncertainty visible.
- [x] Validate bounds, source equality, ordering and overlap before rendering. Reject invalid results.
- [x] Add Flow Read and clear/reset controls. Jump to a valid source block from the panel.

**Verify** Unit-test every anchor against its source slice. Test negation, thresholds, actors, exceptions and conditions across paragraphs. Any unsupported authorization or lost material condition fails the fixture.

## Milestone 4 — Reversible page highlights

- [x] Map captured spans to DOM ranges in the content script, including spans crossing inline nodes.
- [x] Feature-detect CSS Custom Highlight support. Apply scoped highlights without replacing host HTML.
- [x] Revalidate mappings before scrolling or highlighting. Remove stale highlights and offer refresh when the page changes.
- [x] Provide panel-only navigation when mapping is unavailable. Remove extension effects on clear and navigation.

**Verify** Exercise single-page navigation, rerendered articles, links, zoom, keyboard use, reduced motion and screen-reader labels. Confirm page interactions and original text remain intact.

## Milestone 5 — Evaluation and release candidate

- [x] Add synthetic fixtures with answer keys written from full sources before generating paths. Include the cases in the existing evaluation framework.
- [x] Record Strip, Naturalness and Attention observations separately. Track condition loss, false authorization and referral findability. Treat automated scoring as a proxy.
- [x] Add browser integration tests for invocation, mode switching, stale mappings, cleanup and fallback.
- [x] Inspect network activity and packaged files for unintended requests, remote code or captured content.
- [x] Publish a local test report with failures, known limitations and reproduction steps. Include install and removal instructions.

**Release gate** All structural and safety fixtures pass, with zero false authorization in the fixture set. Review semantic misses manually. If the heuristic cannot reliably preserve conditions, keep the affected cases in Full Read and document the limitation. A passing fixture set does not establish human comprehension or speed gains.

## Follow-on work

1. Evaluate the reader pilot described in the [evaluation framework](../evaluation/everyday-writing-framework.md). Keep human results separate from model and fixture results.
2. Design Write and Review in the panel with explicit copy or replace actions. Evaluate editor compatibility and preserve originals.
3. Consider an optional model only after reviewing local failures, data handling, cost and consent. Document payloads and retention before implementation.
4. Review licensing, privacy disclosures, store policies and distribution approval before any Chrome Web Store submission.

## Implementation handoff

Read the protocol and extension spec first. Inspect current repo guidance and existing work before coding. Work through milestones in order, commit tested increments and record deviations and open decisions. This plan authorizes no deployment, store submission or external data transfer.
