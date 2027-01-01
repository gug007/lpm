import { DAY, HOUR, MINUTE } from "./clock";
import type { SeedOpenPull } from "../types";
import { SAAS_APP_PULL_FILES } from "./saas-app-pull-files";

export const SAAS_APP_PULLS: SeedOpenPull[] = [
  {
    number: 64,
    title: "Fix dark mode in the PDF export",
    author: "alex",
    branch: "fix-pdf-dark",
    ageMs: 5 * HOUR,
    checks: { failed: 0, pending: 0, passed: 2 },
    openComments: 0,
    files: SAAS_APP_PULL_FILES[64],
    fromFork: true,
  },
  {
    number: 62,
    title: "Show failed webhooks on the status page",
    author: "sam",
    branch: "feat/webhook-status",
    ageMs: 25 * MINUTE,
    checks: { failed: 0, pending: 0, passed: 3 },
    openComments: 0,
    files: SAAS_APP_PULL_FILES[62],
    body: `Shows the deliveries that failed in the last 30 days, with a button to send each again. Builds on #61.`,
    reviewRequested: true,
    stack: { place: 2, of: 2, on: 61, base: "feat/webhook-retry" },
  },
  {
    number: 61,
    title: "Retry failed webhooks with backoff",
    author: "sam",
    branch: "feat/webhook-retry",
    ageMs: 40 * MINUTE,
    checks: { failed: 0, pending: 2, passed: 1 },
    openComments: 0,
    files: SAAS_APP_PULL_FILES[61],
    body: `A webhook that failed was dropped, so a customer whose server was down for a minute lost events for good.

## What changes

- Each failed delivery is tried again after 1, 5, 25 and 120 minutes
- After the last try it's marked as failed, and the owner gets one email a day
- Retries stop at once when the endpoint is deleted

## To test

1. Point an endpoint at a closed port
2. Send a test event from **Settings › Webhooks**
3. Open the port again and wait a minute

The status page that shows them comes in [the next pull request](https://github.com/acme/saas-app/pull/62).`,
    reviewRequested: true,
    stack: { place: 1, of: 2, base: "main" },
  },
  {
    number: 57,
    title: "Speed up invoice search",
    author: "maria",
    branch: "perf/invoice-search",
    ageMs: 3 * HOUR,
    checks: { failed: 0, pending: 0, passed: 3 },
    openComments: 2,
    files: SAAS_APP_PULL_FILES[57],
    review: { state: "waiting", approvedBy: [], changesBy: [], waitingOn: ["you"] },
    body: `Search loaded every invoice of the account and filtered them in Ruby. Accounts with over 10,000 invoices waited about 4 seconds. It now asks Postgres, with an index on account and number.

- The results stay the same, only faster
- The search field waits 200 ms after you stop typing

To test: open \`/invoices\` and search for part of a number.`,
    reviewRequested: true,
  },
  {
    number: 49,
    title: "Upgrade to Node 26",
    author: "maria",
    branch: "chore/node-26",
    ageMs: 4 * DAY,
    checks: { failed: 3, pending: 0, passed: 1 },
    openComments: 0,
    files: SAAS_APP_PULL_FILES[49],
    isDraft: true,
  },
  {
    number: 42,
    title: "Add a 14-day trial to the billing flow",
    author: "you",
    branch: "feat/billing-flow",
    ageMs: 2 * HOUR,
    checks: { failed: 0, pending: 2, passed: 1 },
    openComments: 2,
    files: SAAS_APP_PULL_FILES[42],
    review: { state: "approved", approvedBy: ["sam"], changesBy: [], waitingOn: [] },
    body: `New accounts get 14 days of the Team plan before they have to add a card.

- The plan card shows the day the trial ends
- No card is asked for until then`,
    mine: true,
  },
  {
    number: 38,
    title: "Move settings to the new form kit",
    author: "you",
    branch: "refactor/settings-form",
    ageMs: DAY,
    checks: { failed: 1, pending: 0, passed: 2 },
    openComments: 1,
    files: SAAS_APP_PULL_FILES[38],
    review: { state: "changes", approvedBy: [], changesBy: ["maria"], waitingOn: [] },
    mine: true,
  },
  {
    number: 33,
    title: "Show seat usage on the plan page",
    author: "sam",
    branch: "feat/seat-usage",
    ageMs: 6 * DAY,
    checks: { failed: 0, pending: 0, passed: 3 },
    openComments: 1,
    files: SAAS_APP_PULL_FILES[33],
    review: { state: "approved", approvedBy: ["maria"], changesBy: [], waitingOn: [] },
  },
];
