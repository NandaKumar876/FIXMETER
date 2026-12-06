# FixMeter project conventions

- Run npm run lint, npm run typecheck, npm test, and npm run build before shipping.
- Keep secrets in local environment files or deployment secrets.
- Keep the local server loopback-bound. Add authentication and ownership before enabling shared merchant access.
- Treat uploaded data and model proposals as untrusted. Verification must remain deterministic and independent.
- Create accepted outcomes and usage events in one transaction. Keep accepted records immutable and use stable identifiers for provider retry.
- Use Stripe test keys and distinguish local estimates, submitted usage, and actual invoice status.
- Document integration checks using the actual environment and providers exercised.
