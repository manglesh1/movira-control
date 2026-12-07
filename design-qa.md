# Transactional booking editor — inline accordion QA

final result: passed

## Source and implementation
The seven section screenshots supplied on November 26 are the current visual/interaction reference. Source folder: /var/folders/0b/kr5186lj6q72vjs93j4zbv8r0000gn/T/.
Focused source: codex-clipboard-77848e4b-0bf8-4957-97c2-ecff9d8b6179.png (734 × 816 pixels).
Implementation: /Users/yogeshniranjan/aero/output/transactional-editor-review/control-accordion-visit.jpg (1470 × 779 pixels, CSS viewport 1470 × 779, 1× screenshot).
Greeting evidence: /Users/yogeshniranjan/aero/output/transactional-editor-review/control-accordion-greeting.jpg.
Combined source/implementation comparison: /Users/yogeshniranjan/aero/output/transactional-editor-review/accordion-comparison.jpg. Source scaled proportionally to 470px width; implementation's editor/preview region cropped then scaled proportionally. Source is a focused panel; implementation includes surrounding accordion headings and live preview. Comparison is behavioral/layout fidelity, not pixel-for-pixel cloning.

## Comparison history and fixes
Previous implementation displayed a section list with a separate property editor below it. User rejected that interaction. Replaced the booking-confirmation content editor with inline accordions. Clicking a heading opens its own body, closes the previous one, and clicking it again collapses it. Captured the revised Greeting and Visit details states and compared them with the supplied reference. Fields now stay under their section heading.

## Required surfaces
- Typography: existing Movira font/fallback preserved; 16px accordion headings, 14px form labels, regular-weight input values. Reference uses larger raster text due to capture scale; no exact font-family match is claimed.
- Spacing/layout: white stacked sections with dividing lines; rich-text toolbar below the text; toggle and label share a row. Optional fields have no repeated visible label. Editor body and preview scroll independently. Manage-booking fields continue below the visible capture and are accessible by scrolling.
- Colors: actual Movira theme accent drives enabled switches. Off state is gray. Purple/reference-blue difference is intentional to preserve theme branding.
- Images: actual logo and dynamic booking QR are retained. No reference venue assets or third-party wallet badges were copied. Control sample has no QR payload, so actual preview correctly omits the QR; CRM booking sample includes it.
- Copy/content: Greeting, Visit details, Product instructions, Order summary, Booking forms, Waiver, Additional information, Terms of entry and Location information are provided. Header/location branding stays tied to location data. Customer-specific amounts and runtime instructions remain protected.

## Verification
- CRM: expanded Order summary; Greeting collapsed. Changed order heading; actual API-rendered preview updated. Disabled Tax; its monetary row disappeared without changing the order total. No publish or send action performed.
- Control: selected Order confirmation; verified inline Greeting and Visit details fields, close/open behavior, token insertion control, themed switches and server preview.
- Browser console: no captured errors in either reviewed tab.
- Backend: 26 tests passed across booking-panel rendering and existing transactional email design tests. Covers legacy preservation, labels, monetary visibility, QR, real links, forms, HTML escaping, location logo, party behavior and customized balance labels.
- Frontend: six section-schema tests passed per repository; both builds passed after final JSX/CSS changes; diff whitespace checks passed.

## Intentional differences and data limits
- Wording and colors use Movira's design and actual labels rather than copying the reference verbatim.
- Form panels render only for real safe form links supplied in event data. This change does not create product-form associations or backfill nonexistent form links.
- Recurring notes, receipt links and optional cost rows require their corresponding real event data. No dummy guest data or links are inserted in real sends.
- Product instructions remain managed at the product; this panel explains their automatic inclusion.
- Existing CRM local location has a broken stored logo asset. That pre-existing data issue is not replaced with a preview-only image.
- Full app mobile viewport validation remains a gap; existing responsive editing/preview switch remains implemented.

## Checklist
- [x] Inline accordion interaction and section-specific controls.
- [x] Shared implementation in CRM frontend and Control.
- [x] Same backend rendering path for preview, tests and actual sends.
- [x] Keep existing templates unchanged until settings are edited/published.
- [x] No production deployment, database migration or customer email sent.


## Follow-up: selected-section preview and unnecessary updates
The user reported that opening sections did not show their content in the right preview. Added a local Selected section view alongside Full email. It focuses a clone of the already-rendered document, preserving original table ancestors, styles and dynamic values. The sandbox remains unchanged (scripts disabled). Missing form/instruction/waiver content gets an explicit reason instead of an empty frame; empty optional paragraphs are identified separately.

Current evidence: /Users/yogeshniranjan/aero/output/transactional-editor-review/selected-section-mobile.jpg (1470px desktop app viewport with a 375px email frame). Browser verified order summary, waiver, location footer, no-form state, full-email restoration and mobile mode. These are intentional functional additions to the original reference; section inputs and accordion layout stay unchanged. No console errors captured in CRM. Control's session expired during review, so its shared code and build were checked but its authenticated preview was not reverified in this pass.

Performance changes: memoized preview/frame components and booking panel derivations; stable design callback; Control design JSON parsed only when content changes; no-op history changes skipped. Content/sample changes use a 450ms debounce, obsolete RTK requests are aborted, and up to five rendered results are cached per editor. Accordion selection and device/view changes do not participate in the API-render effect. No network-count measurement is claimed (the browser inspection scope does not expose performance entries).

Validation: 27 backend renderer tests and six section-schema tests per frontend passed; both frontend builds passed. No template publish or send was performed. Current reviewed result remains passed.


## Follow-up: sample design versus actual booking data
Default booking-confirmation design preview now uses an explicit `previewMode=design` fixture at the preview/test service boundary. It includes a fictional form, coherent order amounts, instructions, waiver, receipt, recurring notes and sample-labeled optional paragraphs. It clones the design and preserves custom wording/toggles; nothing is saved automatically. Booking/custom previews and the production renderer never invoke fixtures. Test-send carries the exact preview mode so its template snapshot matches the reviewed sample.

Current browser evidence: /Users/yogeshniranjan/aero/output/transactional-editor-review/design-preview-form-final.jpg. CRM default preview now renders “Please complete Participant information” and “Complete form” instead of the missing-data message. Additional information and Terms examples were also verified in the browser. Header identifies “Design preview · Sample data”. Generated form/optional sections now inherit the template font instead of the browser serif fallback. The prior comparison found that typography issue; it was fixed and the revised screenshot confirms sans-serif rendering. No CRM console errors captured.

Actual forms: canonical platform booking email payload resolves active product-attached forms within the location, excludes completed responses for that customer/booking and generates existing public form links. Signed booking context is sent back by the portal form and checked against location, booking and customer before storing the response. Unrelated/invalid contexts are rejected. No public form submission was performed in browser verification; this flow was checked with focused unit/contract tests.

Validation: 32 CRM renderer/fixture tests and 7 platform form/booking notification tests passed. Admin, Control and booking portal builds passed; whitespace checks passed in all five affected repositories. No production deploy, template publish or email send performed. Current result remains passed.


## Follow-up: full email scrolling, highlight, move and delete
Removed the Selected section / Full email switch. The full rendered email stays mounted; selecting an accordion scrolls the iframe to the corresponding real section and adds a themed 2px outline. Selection changes do not change srcDoc or trigger the render API. The iframe permits same-origin DOM access for scrolling/highlighting while keeping scripts, forms, popups and top navigation sandboxed.

All visible booking panels now have up/down/delete controls. Metadata preserves draft content so removed panels can be restored through Insert panel; custom panels can be restored too. The renderer applies the same grouping, removal and order to actual sends. Movira's unexposed system accent/powered footer remains outside the customer panel list. Other transactional template required-field validation remains unchanged. Deleting instructions also removes the introduction's instruction prompt.

Browser evidence: /Users/yogeshniranjan/aero/output/transactional-editor-review/full-email-scroll-border.jpg. Verified Booking forms moves above Order summary in both the accordion and rendered email, scroll target settles at about 20px from the iframe top, and the selected row has a solid border. Verified section deletion removes rendered content and Insert panel restores it. No console errors captured. No template published or email sent. Verification edits were exercised as local drafts only.

Validation: 35 backend transactional renderer/layout tests, eight section/layout tests per frontend, and both frontend builds passed. A StrictMode history issue was also corrected: design history updates now happen outside the replayable state updater, preventing duplicate undo entries for move/delete actions.

Current result: passed.


## Fixed panel correction
Header and Location information have no move/delete controls. They are always first and last in the customer panel list and rendered email (inside the fixed system frame). Backend rendering ignores stale or manually edited metadata that tries to remove/reposition them. Adjacent editable panels cannot cross these boundaries. Three frontend layout tests per repository and 36 backend renderer tests passed; both builds passed.


## Compact header options and wording
Editor mode controls and default/customization status moved from the extra mode strip to the three-dot Editor options popover at the end of the CRM top header; Control uses the same popover beside its master heading. Content is now Message, Style is Appearance, and Insert panel is Add a section with Choose a section / Add section controls. Verified mode switching via arrow keys and Enter, returning to Visual editor, Escape dismissal and focus restoration. The portal copies local accent/soft colors to preserve location theming. Evidence: /Users/yogeshniranjan/aero/output/transactional-editor-review/header-editor-options.jpg. Both frontend builds and whitespace checks passed; no template published.


## Email template Settings — 2026-11-29
- Added subject and merge fields, inbox preview text, generated document choices, saved files and uploads.
- Settings are versioned in the existing design JSON; master inheritance/reset and location overrides keep working.
- Inbox text uses the production renderer as a hidden, escaped preheader; the UI displays the resolved inbox summary.
- Original booking PDFs are retained by default; explicit choices apply in dispatch. New selected files are stored outside template snapshots, scoped by location, validated and limited to 10 MB combined.
- Actual CRM browser check: subject/preview text changes and sample receipt resolved through the API; saved-file list loaded. Test edits discarded; no publish or email send.
- Browser file chooser upload was not completed (extension file access unavailable; native picker interrupted). Storage upload/download and attachment bytes verified by isolated automated tests, without a cloud upload.
- CRM: 51 targeted tests passed. Platform booking/document contracts: 9 tests passed. Admin and Control production builds passed.

- Local development without an S3 bucket uses ignored `.local-data/transactional-attachments` storage. Production requires S3 and rejects local file references. Both paths have upload/download round-trip tests.


## Transactional visual editor: inline sections across templates
- All structured transactional templates now use the same inline accordion pattern; order confirmation retains its specialized booking controls.
- One section opens at a time. Selecting it scrolls/highlights the corresponding full-email preview without changing the design or triggering a render request.
- Optional sections move, hide, delete and restore. Archived sections do not render in actual sends. Header/footer and required secure actions remain protected.
- Removed the old separate section-list/properties UI and its unused modal/selection state.
- Browser verified reminder open/close, preview border, move, delete/restore and party invitation required-link protection. No publish/send; test changes discarded.
- 10 frontend tests per repo, 24 renderer tests, targeted lint and both production builds passed.


## Wider central email canvas
- Moved inbox summary into a compact third column at the far right; left editor stays narrow and middle email canvas receives the remaining width.
- Desktop browser measured columns: editor 280 px, email canvas 912 px, inbox 210 px. Section preview highlights remain intact.
- On narrower screens inbox details stack below the canvas; the mobile edit/preview switch remains available.
- Both builds, targeted lint and diff checks passed.


## Equal editor/preview panes (supersedes three-column layout)
- Removed the inbox summary panel and its unused preview metadata state/styles. Inbox preview text remains editable in Settings and continues to render in outbound email.
- Desktop editing and email preview panes each receive half of the available width. Mobile keeps the edit/preview switch.
- Browser verified 701 px / 701 px pane widths and zero inbox panels. Both builds and targeted lint passed.


## Clean top-aligned preview (supersedes equal panes)
- Removed the visible guest-preview heading and sample-data line. Kept accessible preview labeling.
- Moved refresh/desktop/mobile controls into the existing Message/Appearance/Settings strip.
- Left editor uses approximately one-third of desktop width; email canvas uses the rest. Initial preview opens at scroll position 0; explicit section clicks still navigate/highlight.
- Browser verified no preview header, 477 px left / 925 px right at current desktop width, iframe scrollTop 0 and frame aligned with the workspace top. Builds and targeted lint pass.


## Borderless preview canvas
- Removed editor-only frame background, border, shadow and rounded outer card.
- Hid scrollbars in the preview viewport and embedded email document while retaining wheel/touch/keyboard scrolling. Actual outgoing email markup stays unchanged.
- Browser verified transparent outer frame, zero border/shadow, computed scrollbar-width:none, and working wheel scroll to 500.5 px. Both builds and lint pass.


## Order confirmation default section order
- Default rendering and editor now follow: header, greeting, booking summary, waiver/party action, order-details action + visit, product instructions, location/directions, order/payment, optional forms/messages/terms, fixed footer.
- Booking summary and directions are independent panels. New layouts carry version 2. Explicit legacy/custom ordering remains compatible and unchanged.
- Defaults apply at render time without changing stored template records or customer event data. Preview, queued test and actual send share the renderer.
- Browser verified ordered panel IDs and independent directions scroll/highlight; no publish/send.
- 58 CRM tests, 11 frontend tests in each repo and both builds pass. Targeted lint has no errors (existing component-export/memo warnings remain).

## 2026-11-29 — Purpose-specific transactional default section order

- Shared layout policy in CRM rendering, Admin editor and Control editor: payment requests prioritize payment summary/action; receipts prioritize receipt details; waiver requests prioritize signing; reminders separate visit, waiver action, instructions and directions; invitation, RSVP, agreement, cancellation, membership, security, feedback, gift/reward and workspace notices use their own order.
- Existing independent CTA blocks retain their IDs, labels, settings and secure destinations. Reminder macros split only for the known stock HTML structure. Raw HTML/custom designs and existing custom panel orders remain unchanged. Header/footer remain anchored for default layouts. Explicit moves from either section or advanced editors persist; deleted/archived panels are not recreated.
- Validation: CRM 89 focused tests passed, including 8 actual-renderer scenarios; Admin and Control each passed 34 section-layout tests. Both production builds passed; targeted frontend ESLint and git diff whitespace checks passed.
- Browser preview access checked, but localhost was signed out; visual confirmation was not completed. No template published, email sent, commit pushed or deployment run.

## 2026-11-29 — Order Confirmation selected design 2

Shared CRM renderer now applies the selected Signature Hospitality design only to Order Confirmation. Default editor order follows layout v3; existing explicit orders remain intact. Optional ticket label and footer logo controls reflect their defaults. 34 layout tests and production build passed per frontend. Full browser comparisons and validation are recorded in ../movira-crm/design-qa.md.
