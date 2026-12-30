// The notes a sample project starts with, in the "General" chat, oldest first.
export const SAMPLE_NOTES: Record<string, string[]> = {
  "saas-app": [
    "Stripe webhook secret lives in 1Password under \"saas-app / staging\"",
    "Before the billing release: run `npm run migrate` on staging, then check the Plans page",
    "Ask Claude to split PlanCard into a header and a price list once the tests pass",
  ],
  "auth-service": [
    'Read-only login for the staging database is in 1Password under "auth"',
    "Rotate the signing key on the 1st, and restart the workers after it",
  ],
};
