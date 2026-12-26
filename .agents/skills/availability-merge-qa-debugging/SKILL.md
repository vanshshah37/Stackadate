---
name: availability-merge-qa-debugging
description: Test and debug Availability Merge room creation, invites, calendar rendering, vote totals, chat, accessibility, and synchronization.
---

# QA and debugging

Base test expectations on the approved room rules. When filing a bug, record role, device or browser, voting mode, room time zone, reproduction steps, expected behavior, and actual behavior. Use synthetic room data in reports.

- Exercise organizer and guest flows in separate browser contexts. Verify that changing a vote and sending a message update the other context and survive a refresh.
- Check a multi-day split where per-day counts match but the same people cannot attend the whole span. Check separated ranges, week boundaries, two exact slots on one date, and guests in different time zones.
- Test narrow viewports, long member names, many overlapping votes, keyboard input, and readable results without color cues. Include the invite flow from a real WhatsApp link when practical.
- For sync bugs, capture the saved ballot, the events each client received, and what each rendered. Reproduce reconnects and retries before deciding whether the fault is in persistence, delivery, or rendering.
- Retest the affected workflow after a fix and add a targeted regression check when the failure would otherwise be easy to miss.
