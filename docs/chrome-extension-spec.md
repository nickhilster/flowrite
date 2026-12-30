# Flowrite Chrome extension specification

**Status** Proposed v0.1 for implementation review  
**Baseline** [Flowrite protocol](../FLOWRITE_PROTOCOL.md) and [evaluation framework](../evaluation/everyday-writing-framework.md)  
**Target** Chrome desktop, Manifest V3

## 1. Purpose

Bring FlowRead to existing web articles and documents. A reader invokes the extension, selects an article or passage, and sees a sparse path of meaning-bearing source passages while retaining access to the complete original. Flowrite is experimental. Reading speed and comprehension gains remain unproven.

The protocol distinguishes the Flowrite authoring method from FlowRead behavior. This extension applies an extractive reading aid to text written by others. It cannot make every source satisfy the authoring protocol.

## 2. Scope

### First release

- Invoke from the toolbar or a context menu on selected text. Offer an explicit page/article extraction action when no text is selected.
- Show a side panel with Flow Read and Full Read views over the same captured text. Keep headings and source locations available.
- Highlight exact source spans on supported pages after user invocation. Let readers jump to the passage, toggle highlights, refresh the capture and clear all extension changes.
- Select anchors locally with a conservative, deterministic baseline. Label suggestions as heuristic and show a full-text fallback when fidelity is uncertain.
- Include a local evaluation harness and synthetic fixtures for the Strip, Naturalness and Attention checks.

### Later candidates

- **Write** accepts pasted or explicitly selected text in the panel and produces an editable draft following the protocol. Start with copy/replace on explicit user action. Design model access and consent separately before generation.
- **Review** evaluates a draft against its anchors and flags missing conditions. It must distinguish automated checks from human judgments.
- Per-site adapters, persistent opt-in site access, additional browsers and store publication require separate decisions.

### Exclusions

No background browsing, automatic page uploads, account requirement, telemetry, automatic submission or rewriting of the host page. No universal support promise for browser-internal pages, PDFs, canvas editors, cross-origin frames or Google Docs editing surfaces.

## 3. User experience

1. Click the toolbar action or right-click a selection and choose **Read with Flowrite**.
2. Show the capture scope and a preview in the side panel. For a page capture, prefer the main article and let the reader choose selection instead. If extraction is uncertain, offer manual paste.
3. Display the Flow layer with source-order anchors and headings. Keep qualifications together. Show **Check full passage** when a decision depends on nearby context.
4. Selecting an anchor scrolls to its source when the mapping is still valid. Full Read displays all captured text. The webpage remains readable throughout.
5. **Clear** removes highlights and discards the capture. Navigation invalidates the old capture. Refresh is explicit when the page changes.

The panel must work with keyboard navigation, visible focus, accessible labels and status announcements. Do not rely on color alone. Respect reduced motion and support browser zoom.

## 4. Anchor selection and fidelity

Treat source text as authoritative. Anchor text must be an exact excerpt in the first release. Keep source order and preserve the complete capture separately.

- Segment into headings, paragraphs and sentences with stable offsets into the captured text.
- Rank claims, decisions, causal links, distinctions and next actions. Avoid isolated keywords and a fixed density quota.
- Include adjacent negation, uncertainty, thresholds, actors, deadlines and exceptions that materially change a claim. Expand the span when necessary.
- Where conditions are distributed or ambiguous, link to the named source passage with a **check before acting** cue, or omit the claim and show Full Read. Never invent a permission or resolve contradictory source statements.
- Use deterministic checks to reject invalid offsets, altered text and overlapping spans. Heuristics cannot prove semantic fidelity. Flag uncertain cases for full-context reading and evaluate them with fixtures.

The Strip Test asks whether the path preserves the core argument and conditions. The Naturalness Test checks the complete text without emphasis. The Attention Test checks whether each anchor directs attention to meaning. Naturalness of an existing source is reported, not silently rewritten.

## 5. Architecture

- **Extension shell:** MV3 manifest, toolbar action, context menu, side panel and event-driven service worker.
- **Capture:** an injected content script extracts user-selected text or a readable article from the active tab. Return plain text, block metadata and ephemeral DOM mappings. Exclude form fields, editable surfaces, hidden elements, scripts and navigation when extracting articles.
- **Engine:** a pure, testable module segments, ranks and validates source spans. Run locally. Keep extraction separate from selection policy.
- **Presentation:** the side panel renders text safely with DOM text nodes. Use the CSS Custom Highlight API for source ranges where supported. Feature-detect and fall back to panel-only navigation if mapping or highlighting fails.
- **State:** keep captured content in memory or extension session storage only as needed to survive worker suspension. Key it to tab and capture ID. Clear on explicit reset, tab close and navigation. Do not persist page text to sync storage.

Use DOM range mappings that tolerate inline formatting and multiple text nodes. Never replace host HTML. Detect stale ranges before scrolling or highlighting. Limit capture size and offer a smaller selection when exceeded.

## 6. Permissions and privacy

Start with `activeTab`, `scripting`, `contextMenus` and `sidePanel`. Add `storage` only if session state is needed. Avoid broad host permissions. Inject only after a user gesture grants access. Restricted pages display a clear unsupported state.

No remote code or external AI calls in the first release. Bundle all executable code. Do not collect credentials, form contents or browsing history. A future remote model integration needs explicit opt-in, a data disclosure, bounded payloads, retention rules and a separate threat review. Treat webpage content as untrusted data.

## 7. Interfaces

Suggested internal types for implementation

```ts
type Capture = {
  id: string;
  tabId: number;
  sourceUrl: string;
  scope: "selection" | "article" | "paste";
  text: string;
  blocks: { start: number; end: number; kind: "heading" | "paragraph" }[];
};

type Anchor = {
  start: number;
  end: number;
  kind: "claim" | "decision" | "condition" | "referral";
  needsFullContext: boolean;
  targetBlock?: number;
};

type FlowResult = {
  captureId: string;
  anchors: Anchor[];
  warnings: string[];
};
```

Offsets use UTF-16 code units and half-open intervals. Validate bounds against the captured text. Keep DOM nodes in the content script, never in serialized messages. Validate message types, sender tab and capture IDs. Escape all source content by rendering it as text.

## 8. Acceptance criteria

- A user can invoke reading on a supported article or selection, switch modes, navigate to a valid source passage and clear the session.
- The full capture remains available verbatim. Anchors match exact source slices and stay in source order.
- Fixtures cover negation, uncertainty, thresholds, exceptions, distributed conditions, conflicting wording and referrals. Critical condition loss or unsupported authorization fails the case.
- No network request contains page content. No access occurs before invocation. Restricted pages and stale mappings recover without altering the host.
- Keyboard-only operation, screen reader labels, zoom and reduced motion are checked. Panel-only fallback remains usable.
- Report fixture results and known limitations. Human reader studies remain a separate evaluation activity.

## 9. Open decisions

The proposed local heuristic may be too weak for dense material. Evaluate it against the fixtures before choosing an optional model provider. Decide licensing and distribution terms before any store submission. Keep protocol changes separate from extension implementation.
