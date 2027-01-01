import type { SeedMemory } from "../types";

// What agents and automations wrote down in the sample projects' shared memory.
export const SAMPLE_MEMORY: Record<string, SeedMemory[]> = {
  "saas-app": [
    {
      name: "job-fix-ci",
      hoursAgo: 2.9,
      content: `# Fix CI

## Goal

Make the failing checks pass, then push the fix to the same branch.

## Current state

- CI passes on \`feat/billing-flow\` and \`fix/login-redirect\`.
- The billing tests read plan names from \`tests/fixtures/plans.ts\`: change them there, not in each test.
- A runner that loses its network fails every job at once. Start the job again instead of changing code.

## Timeline

- \`feat/billing-flow\`: the billing test expected the old plan names. Updated the fixture and pushed.
- \`fix/login-redirect\`: a type was missing after the merge. Added it and pushed.
- \`main\`: the runner lost its network. Started the job again.
`,
    },
    {
      name: "billing-flow",
      hoursAgo: 26,
      content: `# Billing flow

## Goal

Let a team change its plan without writing to support.

## Current state

- Plans page and checkout work against the Stripe test keys.
- Still to do: prorate a change made mid-month.

## Timeline

- Split PlanCard into a header and a price list.
- Moved the plan names into one file.
`,
    },
  ],
};
