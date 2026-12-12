# IM Warehouse

Order tracker for the Intimissi / Karwa warehouse, Delhi: orders from the Sales Tracker, then allocate to picker, pick (with short qty), check, bill, pack, delivery allocation, dispatch.

App: https://pramod-lgtm.github.io/im-warehouse/
Backend: Google Apps Script Web app (Code.gs kept outside this repo, see SETUP.md given with it).

## Demo logins (change the PINs in Admin after first login)
| Role | Username | PIN | Sees |
|---|---|---|---|
| Admin | admin | 1234 | everything, users, vehicles |
| Warehouse manager | manager | 2222 | all orders, allocate to picker, cluster, billing, delivery, dashboard |
| Picker | picker1 | 3333 | only orders allocated to him |
| Checker | checker1 | 4444 | picked orders to check |
| Biller | biller1 | 5555 | checked orders to bill, hold/unhold, billing import |
| Packer | packer1 | 6666 | billed orders to pack |
| Dispatch | dispatch1 | 7777 | billed/packed orders, delivery allocation, dispatch |

## Flow
1. Sales Tracker orders (Calls with order Trylo / C9) sync every 15 min, or "Sync now".
2. Manager allocates to picker. Picker enters picked qty (short qty shown). Checker checks. Biller enters invoice no, qty, value (or imports the Fusion ERP CSV/XLSX). Packer chooses Baby box and/or Carton and enters the count for each (total boxes = sum). Dispatch sets mode, vehicle, payment mode, then dispatches.
3. Hold / unhold with reason at any stage before dispatch. Held orders show in Dashboard > Pending to bill with age.
4. Order screen lists nearby pending orders (same area / route / within 3 km). Cluster tab groups pending orders by area.

Tap the top title to log out.

## Done by names
At allocation the manager assigns picker, checker, biller and packer. At every step the "Done by" dropdown (users of that role + Admin > Staff names + "Other name") records who actually did the work, so one shared login per counter is fine. Names show in the timeline, order list, CSV export and efficiency table.

## Dealers, area and zone
Dealers tab (admin, manager): search, filter by zone/area, edit zone/area/route/mobile/lat/lng, bulk-set zone, CSV download/upload (id, name, area, zone, route). Area/zone can also be changed from an order. Local edits are never overwritten by the Sales Tracker sync. Cluster view and nearby orders group by zone, then area, then route.

## Hold list
Office coordinator / manager: bottom nav **Hold list**. Paste a collection list (Dealer | Reason | Brand | OS). Import matches each pasted name to a warehouse dealer by name (aliases are not used).

When Sales Tracker has **merged two or more names** for the same dealer (billing / store under two names), the Hold list shows a review flag: **Doosra naam bhi hai: combined OS …**. For that group you see each name's individual outstanding, the combined outstanding, and which names are already on the hold list. The other name is **not** auto-held. Use **Hold this too** only if you decide to add it.

Outstanding figures come from, in order: the pasted list OS, then the warehouse / Sales Tracker overdue, then net OS. If the other name was not on the pasted list, its list OS is missing and overdue is used when available (the gap is shown).

Merge groups are pulled read-only from the Sales Tracker Dealers `merged_into` field and the Merges tab, cached in **HoldMergeCache** (hold-list scope only). Refresh with **Refresh merge groups**. The 15-minute warehouse Dealers sync and auto-hold stay as they were in v27.

## Billing template

Billing > "Download template" gives `Billing_Import_Template.xlsx`; its headers map automatically. EXAMPLE rows are skipped.

## Manual orders (phone / WhatsApp / walk-in / email / salesman)
"+ New order" (admin, manager, dispatch): pick a dealer or add a new one, source, taken by, salesman, brand lines (brand, item, qty, value), remarks, expected dispatch date, priority. Manual orders are numbered W-1, W-2... (Sales Tracker orders show as ST-<id>), follow the same stages, hold and bill matching, and can be edited or cancelled (with reason) until billed. Source shows as a badge, a filter in All orders, on the dashboard and in the CSV.

## Possible duplicates
Admin / warehouse manager: Meri queue chip **⚠ Duplicates** (alongside Picking, Checking, Billing, HOLD; dealer search applies), Sab orders > **⚠ Duplicates**, the filter **⚠ Possible duplicates**, or the red badge on an order. The full list is also at `#/dup` (link from the Meri queue Duplicates summary), but it is not in the bottom nav.

The list groups likely-duplicate orders: same dealer, overlapping brand or item or similar qty/amount, order dates within Settings `dup_days` (default 2). This includes two open (not yet billed) orders, and a billed order paired with a still-open one. Two billed orders are not flagged. Any source (Sales Tracker, warehouse W-, store, phone). Set Settings `dup_st_only` to 1 to go back to only Sales Tracker vs warehouse pairs.

**Merge selected** (2+ open orders, only before billing): choose which order to keep. Other orders become "Merge ho gaya" (not deleted, hidden from queues, src_id kept so sync does not re-import). Default is to combine lines. If one order is already billed, Merge is hidden; use **Cancel as duplicate of &lt;billed order&gt;** on the open one (same merged stage and audit note, no pcs added). Admin only can also **Delete duplicate** for that unbilled order (confirm shows the order number). The billed/invoiced order is never deleted; the open one is archived to DeletedOrders (src_id tombstone so Sales Tracker sync does not re-import it) and removed from Orders/queues.

After a dealer search in Meri queue, admin / warehouse manager can select 2+ orders and tap **Mark duplicate** to create a manual group on this tab (stored in the backend). "Not duplicate" hides an auto or manual group forever.

## Order SLA
Every order must be billed within `sla_hours` of being received (Sales Tracker visit time, or create time for in-app orders). After `cutoff_time`, before `open_time`, and on holidays / weekly off the deadline moves as per the Settings tab. Managers can mark "Waiting for purchase - <brand>" on an order, and record "Purchase aaya" (Dashboard > 📦) to give pending orders of that brand a new deadline. Dashboard shows On time / Due soon / Delayed / Waiting for stock, delayed report and on-time % by day.

## Pending leftover (old order)
When a dealer's earlier order was only partly fulfilled (short pick / billed less than ordered), the leftover quantity stays on **that old order**. Do not raise a new order just to execute that pending.

Warehouse manager (or admin): tap the **dealer name** in Meri queue, review orders with leftover pending, open the order, tap **Pending executed**, enter the leftover qty and assign a **picker**. That same order (leftover lines only) goes back to the picking stage of Meri queue, then through checking and billing as usual. Each cycle is logged (date, qty, picker, and the bill no once billed). Remaining pending reduces after pick/bill; at zero the order is marked **Pending complete**. The original invoice / first pick is not overwritten. Execution history is on the order page.

Meri queue also has a **Pending leftover** chip (includes already dispatched orders). If a new order arrives for a dealer who still has older leftover pending, a warning is shown on the queue card, the order page, and New order. This is separate from **Pending for billing** (orders not yet billed).

Frontend sw **im-warehouse-v32**. Backend schema **20** (`PendingExec` tab).

## Order flow tabs (v36): Picking, Checking, Billing, Packing, Ready for despatch
Meri queue **Sab** list keeps an order until **packing is done**. Stage chips: **Picking** (allocated), **Checking** (picked), **Billing** (checked), **Packing** (billed, waiting for pack + boxes), then **Ready for despatch** (packed, plus already dispatched history). Billed orders no longer leave the queue, so admin / warehouse manager / packer can still press Pack. Ready for despatch is searchable by dealer / invoice / tracking and filterable by bill date (default last 7 days, newest first). Dispatch is done from the order page or Delivery tab.

If leftover pending on that same order is sent back to picking (Pending executed), the order returns to Meri queue at the picking stage, no new order is created.

Needs backend **Code_v36.gs** (admin / manager queue now returns billed; `billedOrders` takes `ready:1`). Deploy order does not matter: old frontend with new backend and new frontend with old backend both work, the packing queue only shows for admin / manager once v36 is pasted.

## Admin order qty edit (v38)
Admin only: on the order page, **Edit qty (admin)** under Items opens per-line qty inputs (whole pcs, 0 or more). Allowed at any stage before dispatch (new, punched, allocated, picked, checked, billed, packed). Blocked for dispatched, cancelled and merged orders, and while a leftover pending cycle is running. Saves via backend action `editOrderQty` (admin role checked on the server).

What changes: line `ordered_qty`, order `ordered_qty` (sum of lines), `edited_at` / `edited_by`. After pick, `short_qty` is recomputed line-wise. If the order already has a leftover pending record, `pending_qty` / `pending_status` are recomputed from the new qty. Not changed: `ordered_value` (value is not derived from qty), `billed_qty`, invoice, picked qty. Every save writes a `qty_edit` row to the Log tab with old->new per line and the total; the order page shows this as **Qty / edit history**.

Needs backend **Code_v38.gs**. Frontend sw **im-warehouse-v38**. Schema unchanged (21).

## Pack box types (v37)
On Pack, the packer selects **Baby box** and/or **Carton** (one or both) and enters a count for each type. Total boxes is the sum and is still stored in `boxes`. The type breakdown is stored in `Orders.box_types` (JSON). The type and count show on the order card, Ready for despatch, Delivery / van plan, and in CSVs that include boxes. Orders packed before this change keep showing only the count.


## Store orders (Karwa Marketing)
A store order is identified only by **source = `Karwa Marketing Store`**. Warehouse creates it on the Store orders tab (`#/sq`), choosing one of the 9 Intimissi / Karwa Marketing stores, and attaches the Order photo. The Pending page photo is required when the store order is billed. Old execution-page photos still display if present. Sales Tracker imports stay `source = Sales Tracker` and are **not** treated as store orders, even if the dealer name looks like a store.

**v49 (needs backend Code_v47):** a new store order can tick several stores (or **Sab stores**). Each ticked store gets its own normal store order with the same brand lines, so pick / bill / dispatch and reports stay per store; the order photo pages are uploaded once to Drive and linked to all of them. Every photo type (Order photo, Pending page, Execution page) takes up to 20 pages: Camera one page at a time, or several photos / a PDF at once, with preview, reorder and remove before saving. On the order page each page can be viewed (Pichla / Agla), moved, removed (the Drive file stays) or more pages added. The sheet keeps the page Drive ids comma-separated in the same photo column, so old single-photo orders read as 1 page. With an older backend the app falls back to one photo per type and creates the stores one by one.

These orders do **not** appear in Meri queue (including Ready for despatch and Pending leftover). They have their own Store orders queue that works the same way: pick / check / bill, leftover pending cycles, and packed orders under **Ready for despatch** (last 7 bill days, newest first; billed orders stay in the queue under **Packing**). The tab is in the bottom nav for every workflow role so the picker, checker and biller can run the same flow; warehouse manager and picker are the primary users. Admin and dispatch can still create a store order.

Frontend sw **im-warehouse-v33**. Backend schema still **20**.


## Performance
Admin and warehouse manager: bottom nav **Performance** (`#/perf`). Retail Hub style team KPIs (orders received, punched, picked, checked, billed, packed, dispatched, with on-time % and average minutes) plus an individual table (orders, pcs, on-time count and %, average time, late, holds, cancellations). Filters: MTD, date range, specific date, role and person. CSV export.

On time for punch / pick / check / bill uses the existing bill SLA deadline (receipt + sla_hours, cutoff / open / weekly off / holidays, or purchase grace). Pack and dispatch are operational: on time if finished on the same IST day the order was billed. Pending now and Late now are a live snapshot.

Frontend sw **im-warehouse-v35**. Backend `Code_v35.gs` (paste + new version). Schema still **20** — no new columns.

Frontend sw **im-warehouse-v36**. Backend schema still **20**.

## Order vs fulfilment
Admin and warehouse manager: bottom nav **Fulfilment** (`#/ful`). Customer-level order vs execution, in pcs. KPIs: ordered pcs / orders / value, fulfilled, not fulfilled (with orders not yet billed), total sales (bill value), Fully / Partly / Not billed counts, and average days from order date to first bill, pack and dispatch. Tabs: Summary (stacked bars per customer, tap to see that customer's orders and lines; brand-wise table), Customer-wise, Order-wise (tap opens the order), Brand / article. Tables sort on header tap and have search. Filters: MTD, date range, specific date (by order date), brand, and Sab / Dealer / Store orders. CSV export per tab.

Fulfilled = billed qty: the first bill (line picked qty when picked line-wise, else order billed qty shared over lines by ordered qty) plus billed leftover cycles (PendingExec), capped per line at ordered. Sales = Billing import invoice values (each invoice once), else the order's bill value. Sales Tracker lines carry brand only, so the article tab shows brand rows unless an item is filled in.

Frontend sw **im-warehouse-v37**. Backend `Code_v37.gs` (paste + new version), read-only `fulfilment` action, and pack box types (Baby box / Carton). Schema **21**: new `Orders.box_types` column only (header appended; no row changes). `boxes` stays the total. Old packed orders without a type still show just the count.

## Several invoices per order (v50, needs backend Code_v48)
Bill step (order page and bulk forward Billing): one or more invoice rows per order, each with invoice no, qty (pcs) and value (Rs); "+ Invoice add" / ✖, totals, and a warning (plus confirm on the order page) when the invoice pcs differ from the picked pcs. Orders.invoice_no keeps the numbers comma separated (max 500 chars, so search and lists still work); billed_qty / billed_value are the totals; the per-invoice detail sits in a new last column Orders.invoices_json, written only when there are 2+ invoices. A leftover cycle can also take several invoices (PendingExec.invoice_no list + invoices_json) without touching the order's first invoice. ERP bill import: an exact invoice no or order ref can add another invoice to an order that is already billed, and a dealer's 2nd bill on the same day joins its order when no other open order fits; unmatched bills can be linked to a billed order as an extra invoice. Fulfilment counts every invoice and sums the values (ERP value wins per invoice). With an older backend the app shows the old single invoice box.

## v50b: ERP bill import review (FIFO)
Needs backend `bill_fifo` (Code_v48b). After picking the file and columns, "Match dekhein (FIFO)" shows three lists: Pakke match (FIFO, auto-linked, editable), Shayad (ranked choices with reasons), Unmapped (link by typing any order, billed too, as an extra invoice). Save links only what you confirm; the rest go to Unmatched bills. Older backend: the old one-click import.

## Return pickups (v52, needs backend Code_v50)
Admin, warehouse manager, office coordinator and dispatch: More (or the tab bar on a wide screen) **Return pickups** (`#/rp`). Approved and partly approved return requests from IM Sales appear here for the warehouse team to collect from the dealer. Each card shows the dealer, items with approved qty and condition, photo count, RR number and who approved it. Open a request to see photos (from the IM Sales Return photos folder, if shared), mark **Pick ho gaya** (date, qty per item, note, optional photo) or **Dealer nahi mila / shop band** (stays pending), then **Warehouse me aa gaya**. Filters: status, area, salesman, search (RR / dealer / item). CSV export. Status is written only on the warehouse sheet; IM Sales reads it back (Settings `warehouse_sheet_id`) to show "Pickup done" to the salesman.

Older backend: the tab opens with a deploy message (paste Code_v50_return_pickups, then Manage deployments > pencil > New version). New tabs Return_Pickups and Return_Pickup_Log are created on first use; existing tabs are not changed and rows are never deleted.

Frontend sw **im-warehouse-v52**. Backend `/workspace/im-warehouse/returnpickups-v50/Code_v50_return_pickups.txt` (built on Code_v49 + Code_return_pickups.gs).

## v55: Cancel at order stage (needs backend Code_v53)
Delete buttons are gone for every role, including admin (order page, Merge tab trash, Duplicates "Delete duplicate"). Use Cancel instead. Old deleted orders stay in Delete log and can still be restored. Merge / Cancel as duplicate are unchanged.

Cancel is allowed at new, punched, allocated, picked, checked, billed and packed (before despatch / deliver). Reason is a dropdown plus note (Dealer ne mana kiya, Duplicate order, Wrong order / galat order, Stock nahi, Other). Who and when are recorded; the order leaves active queues and dashboard counts and appears under a Cancelled chip (Meri queue and Store orders; Sab orders already had a Cancel filter). Linked invoices are never unlinked: non-admin is blocked if an invoice is linked, admin may cancel and the invoice stays. Hold is released. Pending leftover for that order leaves the Pending tab until Reopen. Admin-only Reopen (undo cancel) restores the previous stage.

Roles: admin, warehouse manager, office coordinator. Feature flag `order_cancel`. Older backend: Delete stays hidden and a deploy message asks for Code_v53 (Manage deployments, pencil, New version). The old W-order Cancel prompt still works when the flag is missing.

Frontend sw **im-warehouse-v55**. Backend `/workspace/im-warehouse/cancel-v53/Code_v53.txt`.

## v57: Workflow fixes (needs backend Code_v54)
Ask (Pramod, 11 Dec 2026): Trylo orders auto to punching with Naveen, Checker and Packer as one, picker bulk pick, auto next order, only own orders per user, brandwise daily bill mapping.

- **Own orders only:** a picker sees only orders allocated to him (by login id, or exact login name). A Checker & Packer sees only picked / billed orders assigned to him. Before, an order allocated by name only (Staff name, "Other name", no picker_id) showed to every picker, and every checker / packer saw all picked / billed orders. Names chosen from the dropdown are now matched to the login. A name with no login shows a warning; that order stays with the manager.
- **Flow (final, Pramod 11 Dec):** Pick → **Check & Pack (one step, boxes captured with the check)** → **Billing** → **Ready for despatch**. Billing (order page, bulk forward and ERP bill import) moves the order straight to Ready for despatch; there is no second packing step. Boxes are required for non-Trylo orders at Check & Pack and optional for Trylo (Trylo is billed after checking). A multi-brand order imported brandwise stays at Billing until every brand has a bill. Old orders: `checked` can still be billed (then Ready for despatch); old `billed` orders are still packed with the Pack step (queue chip Check & Pack, bulk forward). Performance shows one "Checked & Packed" step and no Pack row for orders billed straight to ready. Old backend (Code_v53): the app keeps the old Check / Bill / Pack steps.
- **Checker & Packer = one role:** allocation has one "Checker & Packer" choice (stored in checker_name + packer_name, login id in the new `checker_id` column). checker and packer logins can both check and pack. Meri queue / Store orders have one **Check & Pack** chip (picked + billed). Old orders: a billed order with only `packer_name` still shows to that packer login; a picked order with no Checker & Packer stays with the manager, who can use **👤 Checker & Packer assign** (Picking / Check & Pack chip).
- **Trylo punching:** every new Trylo order (TRYLO, TRILO etc., also "C9 + Trylo") is stamped with the punch user: Settings `punch_default_user` (default **Naveen**, matched to a login by name or first name). Only that login (plus admin / manager / coordinator) sees it in Punching and can punch it. If no such login exists, punch roles see it as before.
- **Picker bulk pick:** tick orders in Meri queue, **Bulk pick → Checker & Packer**, choose the Checker & Packer. HOLD orders are skipped. Full qty is picked (short pick: order page).
- **Auto next:** after a picker confirms a pick on the order page, the next order to pick (urgent first, then oldest) opens. When none is left, the queue opens.
- **Brandwise bill mapping:** Billing import has an optional **Brand** column (or the brand is read from the Item text). A bill with a brand only auto-maps (FIFO / 48h) to an order with that brand, qty is compared with that brand's pcs, and a multi-brand order can take one invoice per brand (also on a later day, via `Bills.brand`). A brand mismatch goes to Shayad with a reason and can still be linked by hand. Bills without a brand match as before.

Frontend sw **im-warehouse-v57**. Backend `/workspace/im-warehouse/workflow-v54/Code_v54.txt` (schema 29: Orders.checker_id, Orders.punch_user_id, Bills.brand appended). Old backend: v57 works like v56 (no bulk pick, separate Check / Pack dropdowns).

## v62 (12 Dec 2026), pairs with backend Code_v59

Service worker cache v62. Two additions (Pramod), both hidden on an older backend (features.per_order_deliver_mode / features.bill_no_invoice).

- **Ready for despatch -> bulk Delivered, mode per order:** the bulk Delivered sheet lists every selected order with its own delivery-mode dropdown (Vehicle / Courier / Porter / Speed Post / Hand deliver / Office pickup), preselected with the order's allocated mode (blank = must be chosen). Vehicle shows a vehicle dropdown, optional Ref / AWB. Top "Sab ke liye" + "Sab mein lagao" prefills every row, each row can still be changed. The mode is saved on the order and written in the Log of the dispatch + deliver steps.
- **Billing -> Ready for despatch without invoice details:** the Billing form has an explicit tick "Bina invoice details ke Ready for despatch par bhejein" (single order) and per-order / "Sab ko" ticks in the bulk Billing sheet. A blank invoice without the tick is still rejected. Such orders show an "Invoice baaki" pill; the invoice is added later through the ERP Billing import / manual link (the marker clears itself).

## v61 (12 Dec 2026), pairs with backend Code_v58

Service worker cache v61. Trylo workflow (Pramod): **Punching -> Allocate -> Picking -> Check & Pack -> Billing**. C9 / non-Trylo skip Punching (Allocate -> Picking). No allocation or team pre-assign exists while a Trylo order is still in Punching.

- **Pickup qty at Punching:** the punch page has a Pickup (pcs) input per line (default = ordered qty, 0..ordered). Bulk punch sheet has the same per-line inputs. Punching always pushes to Allocate; the qty stays on the order + lines.
- **Picker sees it:** Allocate / Picking cards show "Pickup qty: 8 / Ord: 10"; the Picking page has a Pickup (pcs) column, a note, and the picked-qty inputs are prefilled with the pickup qty (else the ordered qty). The Allocate form shows a note with the qty.
- **Strict visibility:** `meIs` / `amCP` / User Workload ignore a stale picker_id / checker_id when the (non-empty) name belongs to another login; a biller named on the order is the only biller who gets the Bill step (open to all billers when none / no login).
- Needs Code_v58 (features.punch_pickup_qty, strict_flow); with Code_v57 the pickup UI is hidden and everything works as v60.

## v60 (12 Dec 2026), pairs with backend Code_v57

Two additions for Pramod (admin / warehouse manager), service worker cache v60.

**User Workload** (admin + warehouse manager only, "More" menu > User workload, plus a shortcut button on Meri queue). Shows who has what pending:
- Summary strip (active pending total, Punching, Allocate, Picking, Check & Pack, Billing, HOLD apart, Ready for despatch) and stage chips All / Punching / Allocate / Picking / Check & Pack / Billing / Unassigned with counts, a search box (staff or dealer name) and an Active / HOLD / Sab toggle.
- One card per user with counts per stage + total, pcs, boxes, billed value and a HOLD badge. An Unassigned bucket (Allocate waiting for the manager, orders with nobody named in their stage) is listed first so nothing hides.
- Tap a user, or one stage count, to list the exact orders (dealer, brand, stage tag, date + age, HOLD badge); tap an order to open it.
- Built from the existing orders list (action orders, all), so it works before Code_v57 is pasted. Store orders (own queue) are not included.

**Bulk punch** (needs Code_v57, features.bulk_punch). On the Punching chip of Meri queue the punching user (and admin / manager) gets checkboxes, Select all and "Bulk punch -> Allocate". The sheet lists the orders, done-by defaults to the logged-in user, optional common remark / ref; HOLD orders are shown as skipped. Server action bulkPunch uses the single-order punch (new -> punched), only the user's own punching orders (admin / manager: any), skip reasons are listed. On an older backend the button is not shown (admin keeps the generic bulk forward).

## v58 (12 Dec 2026), pairs with backend Code_v55
- **Carry forward:** last month's HOLD and not executed orders (anything not Delivered / Cancelled; Dispatched stays open until Delivered) show in the current month: "↪ Carry fwd" chip in Meri queue, "Carried" badge, and the "Is mahine" date filter includes them. Code_v55 also stamps carry_month from the 1st (first sync of the month, daily tick, manual carryForwardNow) and Settings show_from no longer hides them. order_date is never changed.
- **Manager Mark Delivered:** warehouse manager / admin can mark any open order Delivered (any stage, HOLD cleared) from the order page or in bulk from the queue (Sab, Carry fwd, HOLD, Pending for billing and work chips). Previous-month orders are archived at once, so they leave the current month and are not carried again. Needs Code_v55 (button hidden on older backends).
- **Re-allocate (manager):** allocated orders get a Re-allocate box on the order page (picker / Checker & Packer).
- **Monthwise MIS** tab (/mis, admin + manager): month-by-month carried in / received / delivered (own + carried) / cancelled / billed / carried out, month dropdown as a search filter, order search + type + status filters, brand split, CSV. Performance and Fulfilment get a **Month** period filter (works on older backends too).
