---
id: SCHED-4515
title: Ack asks to confirm, naming the incident id
status: done
plan: R2
---

From product, after the ack race (meant INC-6367, acked INC-6664 when INC-3529 landed): new incidents stay live
at the top and Ack stays on the row, but Ack asks to confirm, and the confirm names the incident id.

- Clicking Ack opens a confirm (`data-testid="confirm"`) that names the incident id, with
  `data-testid="confirm-ack"` and `data-testid="confirm-cancel"`.
- Only confirm-ack calls `api.ack(id)`; cancel and Escape send nothing.
- The id is fixed when Ack is clicked, so rows that move afterwards cannot change what is confirmed.

Acceptance: click Ack, see the id in the confirm, confirm: that incident is acked. Cancel: nothing is acked.
