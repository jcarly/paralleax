# Account Data Requests: Export and Deletion

Status: Draft; not executable for live requests

Last verified: 2026-12-09

This page records the accepted manual open-alpha approach and the behavior
verified in the repository. It does not authorize database commands or changes
to real accounts. Keep the account-data gate open until the blockers below are
resolved and the procedure is rehearsed on isolated staging.

## Request Intake

The current product decision is to accept requests through the operator contact
published in the alpha notice, verify that the request comes from the account
holder, and use a one-month response target. This is a project operating target,
not a legal conclusion. The [alpha notice template](../alpha-test-notice.template.md)
still has placeholders for the contact address, response procedure, account-data
retention, and backup-deletion window; do not publish or rely on it until those
details and the required legal review are complete.

The API can identify a signed-in account through `GET /api/auth/me`, but there
is no request-intake channel that binds an off-app request to that session, and
no operator identity-check method has been approved. Confirm a low-collection
way to make that link before processing real requests. Do not ask users to share
passwords or session tokens. Until the method and request-log location are
approved, pause the request and ask the supervisor; do not collect identity
documents or invent an alternate verification method.

Once approved, record only a request reference, the account identifier needed
to locate records, received and verification dates, verification result,
requested scope, operator, status, and completion date. Do not put request text,
Story content, export files, passwords, session cookies, or action tokens in the
log. The log location and its retention period must be approved before the
notice is published.

## Current Implementation Evidence

| Area               | Verified behavior                                                                                                                                                                                                                                                                                                              | Consequence                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Account API        | Authentication exposes account details and session revocation, but no account-wide export or account-deletion route or transaction. See [`AuthController`](../../apps/api/src/auth/auth.controller.ts) and [`AuthRepository`](../../apps/api/src/auth/auth.repository.ts).                                                     | An operator cannot safely complete either request through a supported account operation.                                           |
| Story export       | `GET /api/stories/:storyId/export` exports one Story for a user with edit access. It does not export the account or reader progress. See [`StoriesLibraryController`](../../apps/api/src/stories/stories-library.controller.ts) and [`story-metadata.spec.ts`](../../apps/api/src/stories/application/story-metadata.spec.ts). | Do not treat it as an account export; edit access can include a Story the requester does not own.                                  |
| Story deletion     | `DELETE /api/stories/:storyId` is a per-Story operation authorized for the current Story manager. See [`StoriesController`](../../apps/api/src/stories/stories.controller.ts) and [`story-metadata.spec.ts`](../../apps/api/src/stories/application/story-metadata.spec.ts).                                                   | It is not an operator account-deletion workflow and must not be used to impersonate a requester.                                   |
| Reader progress    | Read and delete operations are scoped to one Story and one authenticated user; there is no account-wide progress export. See [`StoriesReaderController`](../../apps/api/src/stories/stories-reader.controller.ts).                                                                                                             | A full account request needs a separate account-scoped inventory and operation.                                                    |
| Ownership transfer | No general Story ownership-transfer route or reviewed operator script exists. The SQL in [`hosting-and-scale.md`](../hosting-and-scale.md) only transfers the legacy `migration-user` owner during a one-time migration.                                                                                                       | Do not reuse that migration SQL for account requests. Story export/import creates a copy; it does not transfer the existing Story. |

The current foreign-key behavior is recorded in the account, access/comments,
and typed-content migrations:

- sessions, reader progress, Story permissions, and account-action tokens
  cascade when a user row is deleted;
- `stories.creator_user_id` has no delete cascade, so an owned Story must be
  handled before its owner can be removed;
- comment-thread `created_by` and message `author_user_id` use `ON DELETE
RESTRICT`; the current deletion policy says comment text remains, but there is
  no safe operator operation to preserve it while removing or reassigning the
  account reference;
- Story change events set `actor_user_id` to `NULL` when that user is deleted.

These are schema effects, not a complete or tested account-deletion procedure.
No deletion transaction currently orders or verifies them. Do not issue direct
SQL against staging or production to approximate one.

The repository's backup runbook gives an initial target of 14 daily and 8 weekly
verified backups. It also says provider lifecycle rules are external to the
application and must be configured and verified. The alpha runbook does not yet
confirm a live lifecycle policy, so no exact backup-erasure date can currently
be promised.

## Handling Requests With the Current Code

### Export

The accepted export scope is the account data, Stories owned by the account,
and that account's reader progress in JSON. A future exporter must exclude
password hashes, session tokens, action tokens, and data belonging to other
accounts, including their reader progress. The existing per-Story export is
not sufficient to prove that scope.

**Current action: stop.** There is no account-scoped export operation, agreed
delivery channel, or verified procedure for checking a complete export without
exposing another account's data. Do not assemble or send an export with ad hoc
SQL or by combining per-Story downloads. For shared Stories, the export policy
for collaborator-authored content is also unresolved; do not decide whether to
include or redact that content in this lot.

### Deletion

The current decision is to delete owned Stories by default after informing the
requester. If collaborators are present, offer a transfer to a collaborator
named by the requester only when that collaborator agrees. Contributions to
Stories owned by others remain; account identity is removed from Story change
events through the `actor_user_id` foreign-key action. A comment message that
contains personal data is deleted on request, while other comment text remains.

**Current action: stop before changing data.** There is no account-deletion
transaction or operator route, no general ownership-transfer operation, and no
safe way to resolve the comment `RESTRICT` references while preserving the
accepted comment behavior. If a transfer is requested, do not change
`creator_user_id` manually. If a comment needs removal or reassignment, or the
requester's intent is unclear, record the case without sensitive content and
submit it to the supervisor. Do not delete the user row or any related records
manually.

## Staging Rehearsal

Run this checklist only after PAR-21 has provisioned an isolated staging
environment, an approved identity and delivery process exists, and the missing
operations have been implemented and reviewed. Use synthetic data only; never
point the exercise at production.

1. Create two synthetic accounts, a Story owned by each account, one shared
   Story, comments from both accounts, and reader/simulation/manual progress for
   both. Record only synthetic identifiers.
2. Verify that an unverified or wrong-account request cannot read or change the
   other account's records. Verify the approved low-collection identity check
   without collecting extra identity data.
3. Export the requester account. Confirm the JSON contains only the approved
   account fields, owned Stories, and that account's progress; confirm it
   excludes password hashes, tokens, and the other account's private records.
   Do not retain the export contents as evidence.
4. For a shared owned Story, record the requester's choice and the named
   collaborator's explicit acceptance or refusal. On acceptance, verify the
   approved transfer preserves the existing Story and changes its owner. On
   refusal, verify that no transfer occurs and follow only the deletion choice
   the requester already authorized; pause if that authorization is unclear.
5. Rehearse deletion and verify expected Stories, sessions, permissions,
   progress, action tokens, comments, and history behavior. Inject a failure at
   each transaction boundary and verify that no partial account deletion is
   reported as complete.
6. Record the synthetic test IDs, code revision, schema version, outcomes,
   failures, and backup lifecycle policy. Do not include Story content,
   credentials, or export data in the evidence.

The full exercise has not run: the staging environment is not provisioned, and
the required account-level operations do not exist. Keep this limitation visible
in the parent ticket and alpha readiness record.

## Blockers and Proposed Follow-up

PAR-29 covers this documentation and local code review only. Separate work is
needed to approve the identity check, request-log location and retention, secure
export delivery, the shared-Story export scope, and actual backup-erasure
wording; implement an account-scoped JSON export; and design a reviewed
deletion/transfer operation with explicit comment and history behavior plus
synthetic database tests. Rehearse that work on staging after PAR-21. This page
does not choose those product, legal, or operational details and does not close
the parent ticket.

## Verification Status

- **Verified in code:** the routes, authorization scopes, and foreign-key
  actions listed above.
- **Existing local tests:** per-Story export/deletion tests and migration
  constraint tests exist; they do not cover account export or deletion.
- **Run for this documentation change:** formatting check only; no application
  or database test is claimed.
- **Staging:** not run; the environment is not provisioned and the account
  operations are not implemented.
