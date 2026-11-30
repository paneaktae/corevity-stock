# Invoices — production deployment 2026-11-22

User explicitly requested "Back up and deploy".

- Commit: `7ca510a` on `main` (clean tree). Checks: `npm run check`, 211 tests (invoice workflow +
  print layout). Full flow tried locally: QT → INV → deposit complete (RESERVED) → payment complete
  (SOLD, sale recorded, reservation cleared).
- D1 backup: `output/d1-backup-2026-11-22-pre-0044.sql` (local, gitignored; 2.7 MB, 188 products).
- Remote D1: applied `0044_invoices.sql` only — new tables `invoices`, `invoice_items`,
  `invoice_status_history`, `invoice_number_sequences`; nullable `invoice_id` on `reservations` and
  `product_sales`. No existing data changed (188 products, 0 reservations before and after).
- Management Worker `fitness-equipment-manager`: `ec129703` → `91a1988e-4e63-4c2e-a848-9c5930866feb`.
  No secret or var changes. Catalog Worker unchanged.
- Verified live: custom domain serves `index-19iDqRJE.js` (matches `dist/client`, contains the
  `/invoices` routes); `/invoices` page 200; anonymous `/api/invoices` and `/api/quotations` 401.

## Behaviour

- Invoice created from a quotation (one non-cancelled invoice per quotation); quotation → ACCEPTED.
- DEPOSIT_COMPLETE reserves every invoice product for the invoice customer (`reservations.invoice_id`);
  PAYMENT_COMPLETE inserts `product_sales` (`invoice_id`, selling price = line total) so products
  become SOLD. All-or-nothing; 409 lists SKUs that are sold, unavailable or reserved for someone else.
- Cancelling after the deposit deletes the invoice's reservations; paid invoices cannot be cancelled.

## Rollback

Code: redeploy `ec129703` (`wrangler rollback`). The new tables/columns are additive and unused by
older code; drop them only if invoices must be removed entirely (restore from the backup above).

## Follow-up 2026-11-22: delete, create page, Thai/English documents (ea35b06)

User requested "Commit and deploy".

- `DELETE /api/invoices/:id` (not for PAYMENT_COMPLETE; deposit-complete invoices release their
  reservations in the same status-guarded batch). `/invoices/new` finds a quotation by number or
  customer and creates the draft. Quotation and invoice documents get a ไทย/English switch with an
  inline preview; print/PDF and HTML download use the chosen language (`-TH`/`-EN` file names).
- Checks: `npm run check`, 214 tests; create page, TH/EN preview (quotation and invoice) and delete
  tried in the local app.
- Worker `91a1988e` → `421f54ae-2c0a-4194-bf10-36d43364dcdb`; no migration, secret or var changes.
- Verified live: custom domain serves `index-CColghLu.js` (matches `dist/client`, has `/invoices/new`)
  and `QuotationPdf-BrF9JAEK.js` (has the preview); `/invoices/new` 200; anonymous
  `DELETE /api/invoices/:id` 401.

## Follow-up 2026-11-22: Thai/English terms, no delivery terms on invoices (a4efb3b)

User requested "Back up and deploy".

- D1 backup: `output/d1-backup-2026-11-22-pre-0045.sql` (local, gitignored; 2.7 MB, 4 quotations,
  2 invoices).
- Remote D1: applied `0045_bilingual_terms.sql` only — empty `*_en` term columns on
  `quotation_settings` (incl. `bank_details_en`), `quotations` and `invoices` (payment/warranty).
  Existing rows unchanged (4 quotations, 2 invoices, Thai default terms intact).
- Forms take each term in Thai and English; documents print the term in their language and fall back
  to the other. Invoices no longer copy, show or print delivery terms.
- Checks: `npm run check`, 217 tests; settings, quotation form, invoice form and TH/EN invoice preview
  tried locally.
- Worker `421f54ae` → `e6a5ccf0-77e7-4d0c-8a41-4bc76b14f25b`; no secret or var changes.
- Verified live: custom domain serves `index-DKEl7bzc.js` (matches `dist/client`, has the bilingual
  term fields); anonymous `/api/quotation-settings`, `/api/invoices`, `/api/quotations` 401.
- To do by the user: fill in the English default terms in Settings › Quotations.

## Follow-up 2026-11-22: Auto English for terms in Settings (631116f)

User requested "Commit and deploy".

- `POST /api/quotation-settings/translate` (session-protected) translates Thai term texts with the
  existing AI provider settings (`AI_API_KEY` secret, `AI_MODEL`, `AI_BASE_URL`); nothing is saved.
  Settings › Quotations: "Auto English" for all terms (asks before replacing English text) and a
  per-term "translate from Thai" link; results only fill the form for review.
- Checks: `npm run check`, 221 tests (incl. `tests/translate.test.ts` with a fake provider); real
  translation tried locally.
- Worker `e6a5ccf0` → `0fda58ef-05a8-40f8-8348-fa5abb71d867`; no migration, secret or var changes
  (`AI_API_KEY` already set in production).
- Verified live: custom domain serves `index-CzeaxPMg.js` (matches `dist/client`, calls the translate
  endpoint); anonymous `POST /api/quotation-settings/translate` 401.

## Follow-up 2026-11-22: status badge colors, compact search badge (c917b91)

User requested "Commit and deploy".

- Quotation/invoice status badges colored per status with dark-theme variants; the status badge in the
  create-invoice quotation search no longer stretches. CSS/markup only.
- Checks: `npm run check`, 221 tests; badges checked in light and dark themes locally.
- Worker `0fda58ef` → `b48b141c-ab11-40db-a15d-38f97a3c5201`; no migration, secret or var changes.
- Verified live: custom domain serves `index-DrGVgkFl.css` / `index-Cki4V45t.js` (match `dist/client`),
  CSS contains the new badge rules.

## Follow-up 2026-11-22: delete quotations (8f37b32)

User requested "Commit and deploy".

- `DELETE /api/quotations/:id`: removes the quotation, its items/history (cascade) and its own R2
  copies; logged on the customer. Refused (409) while any invoice references it; guarded in the same
  batch with `NOT EXISTS(invoices)`. Quotation page: Delete button with confirmation, disabled when
  an invoice is linked.
- Checks: `npm run check`, 222 tests; delete and the blocked case tried locally.
- Worker `b48b141c` → `05a1ca97-00fa-4a73-be81-8d1f08e9255d`; no migration, secret or var changes.
- Verified live: custom domain serves `index-aeSqIHSz.js` (matches `dist/client`, has the button);
  anonymous `DELETE /api/quotations/:id` 401.

## Follow-up 2026-11-22: bank account name/number on invoices only (1d8c8a0)

User requested "Back up and deploy".

- D1 backup: `output/d1-backup-2026-11-22-pre-0046.sql` (local, gitignored; 2.7 MB).
- Remote D1: applied `0046_bank_account_number.sql` only (`quotation_settings.bank_account_number`,
  empty). Settings row intact; production then had 2 quotations and 1 invoice (user deletions since
  the 0045 backup).
- Settings: "Bank details" is now Bank account name (Thai/English, `bank_details`/`bank_details_en`)
  plus Bank account number. Invoices print both (name in the document language); quotations print no
  bank details.
- Checks: `npm run check`, 223 tests; settings save and TH/EN invoice/quotation previews tried locally.
- Worker `05a1ca97` → `2d2d7373-921a-45eb-b2ea-5395957322d1`; no secret or var changes.
- Verified live: custom domain serves `index-DK2qEYuX.js` (matches `dist/client`) and
  `QuotationPdf-BfxjqVhY.js` (has the bank account rows); anonymous `/api/quotation-settings` 401.
- To do by the user: fill in the bank account name and number in Settings › Quotations.

## Follow-up 2026-11-29: payment slips on invoices (497a49e)

User requested "Back up and deploy".

- D1 backup: `output/d1-backup-2026-11-29-pre-0047.sql` (local, gitignored; 3.0 MB).
- Remote D1: applied `0047_invoice_attachments.sql` only — table `invoice_attachments` (cascade with
  the invoice), index, and trigger `invoice_attachments_limit` (max 5 per invoice). Existing data
  intact (204 products, 4 quotations, 2 invoices).
- API: `POST/GET/DELETE /api/invoices/:id/attachments[/:attachmentId]` — JPEG/PNG/WEBP/PDF detected
  from bytes, 10 MB max, R2 key `invoices/<id>/attachments/<id>`, served `private, no-store` +
  `nosniff`. Deleting an invoice removes its slip files. Invoice page: Payment slips section.
- Checks: `npm run check`, 224 tests; upload (TH file name, PNG + PDF), limit message and delete tried
  locally.
- Worker `2d2d7373` → `51978113-d14e-4ef2-8791-bf0e548f0e90`; no secret or var changes.
- Verified live: custom domain serves `index-JbNxWZ5k.js` (matches `dist/client`, has the slips UI);
  anonymous upload and view endpoints 401.

## Follow-up 2026-11-29: Sales summary report (a81323c)

User requested "Commit and deploy".

- `GET /api/reports/sales?from&to` (session-protected) + Finance › Sales summary page (`/sales-summary`).
  Paid = invoices with status PAYMENT_COMPLETE, dated by the Bangkok date of that status change.
  Revenue = grand total − VAT; cost = `product_sales.purchase_cost` (fallback product cost) +
  `expense_allocations` of non-voided expenses; profit/margin per invoice, product, category, month;
  open invoices (ISSUED / DEPOSIT_COMPLETE) with deposits and balance due; non-THB invoices excluded
  from totals and listed. CSV export of invoice and product tables.
- Checks: `npm run check`, 227 tests (incl. `tests/sales-report.test.ts`); page tried locally on desktop
  and phone width.
- Worker `51978113` → `12e14937-d84b-42d7-8400-2cd22afe601e`; no migration, secret or var changes.
- Verified live: custom domain serves `index-D-JXrz3C.js` (matches `dist/client`); `/sales-summary` 200;
  anonymous `/api/reports/sales` 401; report SQL run read-only on production D1 without errors
  (0 paid invoices, 1 open invoice at the time).

## Follow-up 2026-11-29: Finance menu group moved up (af37155)

User requested "Commit and deploy".

- Sidebar order: Overview → Finance (Finance, Sales summary, Expenses) → Products & inventory → …
- Checks: `npm run check`, 227 tests; sidebar checked locally.
- Worker `12e14937` → `f08725ad-c6df-40ff-9366-fe9c2df6d6fb`; no migration, secret or var changes.
- Verified live: custom domain serves `index-Bj8fcGd1.js` (matches `dist/client`); its navigation array
  lists Overview, Finance, Products & inventory in that order.

## Follow-up 2026-11-29: header notification bell (315d2f1)

User requested "Commit and deploy".

- `GET /api/notifications` (per person: unread non-junk emails for team members, team chat after the
  server read cursor with mentions flagged, LIVE Messenger conversations with `unread_count>0`) and
  `POST /api/notifications/read-all` (emails + team chat only). Header bell adds unread customer chats
  from the browser's read cursors; mark-all also moves the team chat and customer chat browser cursors.
- Checks: `npm run check`, 228 tests; bell, mention tag, mark-all and phone layout tried locally.
- Worker `f08725ad` → `974bbb66-28b5-4bfd-81cc-d0bd656d001e`; no migration, secret or var changes.
- Verified live: custom domain serves `index-DWDa35aC.js` (matches `dist/client`, has the bell);
  anonymous `/api/notifications` and `read-all` 401; the notification SQL ran read-only on production
  without errors. Note: 31 LIVE Messenger conversations had `unread_count>0` at deploy time, so every
  bell starts with those until they are opened in Messenger Inbox.

## Follow-up 2026-11-30: overdue invoice reminders, lead source and lost reason (d900634, migration 0048)

User requested "ขึ้น production เลย" (deploy to production).

- Migration `0048_lead_source_lost_reason.sql`: `leads.source`, `leads.lost_reason`, `leads.lost_note`
  (CHECK-constrained, default `''`); Messenger / Lead Ads leads backfilled; indexes `leads_source_idx`
  and partial `invoices_open_due_idx`.
- Invoices: ISSUED / DEPOSIT_COMPLETE past `due_date` (Bangkok day) = overdue, due within 3 days =
  due soon; balance = total, or total − deposit after DEPOSIT_COMPLETE. Dashboard banner + panel,
  `/invoices?due=OVERDUE|DUE_SOON` filter and badges, header bell for the invoice's sales contact
  (not cleared by mark-all-read).
- Leads: source on the form and detail; Meta-created leads tagged automatically; LOST requires a reason
  (API 422 otherwise), reopening clears it. Dashboard: last 90 days by source + lost reasons.
- D1 backup: `output/d1-backup-2026-11-30-pre-0048.sql` (local, gitignored; 3.0 MB; last migration 0047).
- Checks: `npm run check`, 233 tests; dashboard, invoice filter, bell and lost-reason flow tried locally.
- Worker `9e3d5dfe` → `8571301c-6680-4cb2-ac27-d109f0ebf587`; no secret or var changes.
- Verified live: custom domain serves `index-Cf686beo.js` (matches `dist/client`, contains the new panels);
  anonymous `/api/dashboard` and `/api/invoices?due=OVERDUE` 401; new columns and indexes present on
  production D1; reminder query ran read-only (1 open invoice, none overdue or due within 3 days).
  Production had 0 leads, so the backfill changed no rows.

## Follow-up 2026-11-30: delivery notes (17af1ed, migration 0049)

User requested "ขึ้น production เลย" (deploy to production).

- Migration `0049_delivery_notes.sql`: `delivery_notes`, `delivery_note_items`, `delivery_note_sequences`;
  partial unique index `delivery_note_items_active_line_idx` (one open delivery note per invoice line).
- `/api/deliveries` (list/filter, `source/:invoiceId`, create, detail, edit, status). Create only from
  DEPOSIT_COMPLETE / PAYMENT_COMPLETE invoices; DELIVERED requires the receiver's name; invoices with
  open delivery notes cannot be cancelled or deleted. New menu `/deliveries`, section on invoice pages,
  Thai/English printable delivery note (no prices). Quotation print split into shared pieces; quotation
  and invoice HTML output checked byte-identical before and after.
- D1 backup: `output/d1-backup-2026-11-30-pre-0049.sql` (local, gitignored; 3.0 MB; last migration 0048).
- Checks: `npm run check`, 237 tests; create (partial trip), print preview, mark delivered and list tried locally.
- Worker `8571301c` → `de3862c7-d73a-488e-b5b5-d1b5d5402109`; no secret or var changes.
- Verified live: custom domain serves `index-CUOfyZ3w.js` (matches `dist/client`, has `/deliveries`);
  anonymous `/api/deliveries` and `/api/deliveries/source/x` 401; `/deliveries` SPA route 200; new tables
  and index present on production D1 (0 delivery notes).

## Follow-up 2026-12-01: quotation bank option, invoice delivery note button, Special discount (4c559a4, migration 0050)

User requested "Yes, deploy".

- Migration `0050_quotation_show_bank_account.sql`: `quotations.show_bank_account` (0/1, default 0).
  Quotation form checkbox prints the Settings bank account name/number on that quotation; duplicates copy it.
- Invoice page header: "Create delivery note" link for DEPOSIT_COMPLETE / PAYMENT_COMPLETE invoices.
- English "Quotation discount" label renamed "Special discount" (quotations and invoices; Thai unchanged).
- New quotation items no longer prefill Description from the product.
- D1 backup: `output/d1-backup-2026-12-01-pre-0050.sql` (local, gitignored; 2.9 MB; last migration 0049).
- Checks: `npm run check`, 238 tests; bank option save/print, invoice button visibility and empty
  description tried locally.
- Worker `de3862c7` → `c0d80e3f-c3f2-4eb9-9e0b-0af613e36da1`; no secret or var changes.
- Verified live: custom domain serves `index-BsQA3GI3.js` (matches `dist/client`); `QuotationPdf-7YQRKQm9.js`
  has "Special discount"; anonymous `/api/quotations` and `/api/invoices` 401; column present on
  production D1 (5 quotations, all 0).

## Follow-up 2026-12-01: Gym space designer (75b7042, no migration)

User requested "Deploy เลย".

- New `/space-designer` page (Products & inventory → "Gym space designer" / "ออกแบบพื้นที่ยิม"): custom room
  size, machine library with typical footprints, add from inventory, drag/rotate/resize, walking-space
  clearance, density badge, overlap/too-close warnings, present (fullscreen) mode.
- Front-end only: layouts are stored in the browser (`localStorage` key `corevity-space-layouts`), not D1.
- Checks: `npm run check`, 238 tests; add, drag (real mouse), room presets, light/dark tried locally.
- Worker `c0d80e3f` → `f5f95232-cc9e-4dcc-9517-b861b5e09781`; no secret or var changes.
- Verified live: custom domain serves `index-Cz09hmQK.js` (matches `dist/client`, contains `space-designer`);
  `/space-designer` SPA route 200; anonymous `/api/products` 401.

## Follow-up 2026-12-01: shared gym space designer layouts (5d7d4e0, migration 0051)

User requested "Deploy เลย".

- Migration `0051_space_layouts.sql`: `space_layouts` (room/clearance in cm, `items` JSON array, `version`
  for optimistic concurrency, created/updated by + at).
- API `/api/space-layouts` (GET list, POST, PUT `/:id` with `version` → 409 `LAYOUT_CHANGED` when stale,
  DELETE `/:id`). Planner autosaves (~0.7 s after the last edit); browser-only layouts from f5f95232 can be
  moved to the shared list from a banner.
- D1 backup: `output/d1-backup-2026-12-01-pre-0051.sql` (local, gitignored; 2.8 MB; last migration 0050).
- Checks: `npm run check`, 240 tests; import, autosave, conflict + reload, copy and delete tried locally.
- Worker `f5f95232` → `219a8624-45c2-4bca-bb34-1e519b014c9a`; no secret or var changes.
- Verified live: custom domain serves `index-iwjdihlW.js` (matches `dist/client`, calls `/space-layouts`);
  anonymous GET/POST `/api/space-layouts` 401; table present on production D1 (0 layouts).

## Follow-up 2026-12-01: space designer list page and multi-floor designs (7f6a40e, migration 0052)

User requested "Deploy เลย".

- `/space-designer` is now a list of designs (thumbnail, floors, machines, search, copy, delete);
  `/space-designer/:id` opens the editor. Designs have 1–20 floors (own name, size and machines), floor tabs,
  copy/delete/reorder floors, move a machine to another floor, all-floor totals.
- Migration `0052_space_layout_floors.sql` rebuilds `space_layouts`: `room_width_cm`/`room_depth_cm`/`items`
  replaced by `floors` JSON; each existing row became one floor `floor-1` "Floor 1" (version kept).
  API adds `GET /api/space-layouts/:id`; bodies now carry `floors` (old shape is rejected with 422).
- D1 backup: `output/d1-backup-2026-12-01-pre-0052.sql` (local, gitignored; 2.8 MB; last migration 0051;
  1 layout "TEST", 400×500, 0 machines, version 6).
- Built before migrating, then migration and `wrangler deploy` ran back to back to keep the schema/code gap short.
- Checks: `npm run check`, 241 tests (incl. 0052 conversion test); list, create, floors, move between floors,
  copy, delete and legacy import tried locally.
- Worker `219a8624` → `5df50546-27c1-4767-b97a-2d65f3cf0502`; no secret or var changes.
- Verified live: custom domain serves `index-CXj95L2b.js` (matches `dist/client`, has floor tabs);
  `/space-designer` and `/space-designer/:id` 200; anonymous `/api/space-layouts` 401; "TEST" converted
  to one floor on production D1 (version 6).
