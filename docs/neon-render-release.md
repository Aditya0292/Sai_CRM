# Neon and Render release checklist

## Rotate the exposed credentials

1. In the production Neon project, identify the database role named in the existing Render `DATABASE_URL`. Reset that role's password in Neon. Copy a fresh connection string for the same branch, database and role. Replace all saved copies used by the API, workers and migration jobs. Review Neon and Render logs for unexpected access since the credential was exposed.
2. In Render, open the API service's **Environment** tab. Replace `DATABASE_URL` with the new Neon connection string. Set `ADMIN_PASSWORD` to a new, unique password from the owner's password manager. Set `AUTH_SECRET` to a separate cryptographically random value of at least 32 bytes. Store both as server-only environment variables.
3. Apply migration `00010_atomic_financial_deletion.sql` to disposable staging first. Verify the database and API checks there. For production, schedule a maintenance window, stop financial writes, apply the migration, deploy the API and frontend, and have users refresh the PWA or Android web view before reopening writes. Cached older clients can still attempt the legacy sequence of child deletes.
4. Deploy the Render API with the rotated variables. Existing API sessions need a fresh login after signing-secret rotation. Verify health, a fresh owner login, rejection of an old session, and verified PostgreSQL TLS. Confirm other database consumers were updated.

For a separate staging environment, use different credentials and synthetic data. No credential value belongs in Git, chat, a frontend environment variable, or a build log.

Provider instructions: [Neon credential rotation](https://neon.com/faqs?a=078a9ae9-53ac-4b74-bf25-acb052baad80) and [Render environment variables](https://render.com/docs/configure-environment-variables).

## Staging evidence

- Use a fresh disposable database for `TEST_DATABASE_URL` and run `npm run test:rls`. This suite applies the identity migration and synthetic seed itself. A connection or setup error now fails the suite.
- On a separate disposable database, apply all migrations, seed synthetic identities, then execute [the financial deletion SQL checks](../tests/integration/financial-deletion.sql). They cover successful deletion, staff denials, accounting guards, audit records, and late-failure rollback.
- From the staging frontend, verify an owner can delete an eligible unpaid Cattle Feed bill and an unposted draft purchase order. Confirm the underlying ledger, item, and audit records. Verify that staff, paid bills, and posted orders are denied. Reconcile the staging ledger afterwards.
- Confirm the Render edge supplies the trusted client IP header and check that the configured instance count matches the current single-process rate limiter. Use shared rate-limit storage before running multiple API instances.
- Verify production release separately after staging passes. Local PostgreSQL coverage does not substitute for hosted staging, Android/PDF acceptance, or restore evidence.

Bill creation and editing still use separate writes. The deletion rollback checks apply only to the new deletion commands. Reconcile existing ledgers and cost snapshots before release, and treat any bill-save partial-write issue as a separate release blocker.
