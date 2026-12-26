---
name: availability-merge-senior-dev
description: Plan and review Availability Merge architecture, room permissions, availability rules, time zones, and cross-device vote and chat consistency.
---

# Senior development

Read the project requirements and resolve any open product rule that changes the data model before committing the architecture.

- Plan a static frontend with a managed shared backend if it meets the project's cost and realtime needs. Compare cross-device sync, guest identity, hosting limits, and a reliable way to recover after reconnecting.
- Treat the room link, room membership, and organizer permissions as separate concepts. Enforce write permissions and room boundaries in the backend. The organizer controls room options and confirmation. A member controls their own ballot and authored messages according to the agreed rules.
- Model all-day selections as calendar dates. Store exact slots with unambiguous instants and the room time zone, and define how users select times around clock changes.
- Derive results from member ballots. Count each member once per date or slot, and count only members available on every required date when scoring a multi-day option.
- Keep vote updates safe to retry and local state reconcilable with the shared state. Verify normal room actions with two independent sessions.
