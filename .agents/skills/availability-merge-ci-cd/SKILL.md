---
name: availability-merge-ci-cd
description: Design and maintain Availability Merge build checks, deployment previews, environment separation, release smoke tests, and rollback.
---

# CI and CD

Use this skill for release planning during design. Configure the pipeline once implementation is approved and the repository, hosting, and backend choices are known.

- Run the project's deterministic checks and production build for proposed changes. Make failure messages actionable and publish a review preview when the chosen setup supports it.
- Separate preview and production data and credentials. Keep privileged keys in the platform's secret store and verify that generated frontend assets contain only approved public configuration.
- Define the production trigger and rollback before the first release. Plan compatible database migrations so a frontend rollback still works.
- Smoke-test sign-in, an invite opened in a second session, a vote visible to both sessions, and one chat message. Use designated test rooms and report any skipped check.
