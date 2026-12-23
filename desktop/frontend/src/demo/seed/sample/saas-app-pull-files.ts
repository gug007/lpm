import type { SeedChange } from "../types";
import { PDF_AFTER, PDF_BEFORE } from "./pictures";

const added = (path: string, lines: string[]): SeedChange => ({
  path,
  status: "added",
  original: "",
  modified: lines.join("\n"),
});
const edited = (path: string, before: string[], after: string[]): SeedChange => ({
  path,
  status: "modified",
  original: before.join("\n"),
  modified: after.join("\n"),
});

/** What each of the sample's open pull requests changes, by its number. */
export const SAAS_APP_PULL_FILES: Record<number, SeedChange[]> = {
  64: [
    edited(
      "src/export/pdf.ts",
      ["export function pdfTheme() {", "  return getTheme();", "}"],
      ["export function pdfTheme() {", "  // Paper is white whatever the app's theme is.", "  return lightTheme;", "}"],
    ),
    edited("src/export/__snapshots__/invoice.png", [PDF_BEFORE], [PDF_AFTER]),
  ],
  62: [
    edited(
      "src/lib/stripe-webhook.ts",
      ["    if (attempt >= 5) throw err;", "    await wait(backoff(attempt));"],
      [
        "    if (attempt >= 5) {",
        "      await failures.record(hook, err);",
        "      throw err;",
        "    }",
        "    await wait(backoff(attempt));",
      ],
    ),
    added("src/pages/status/FailedWebhooks.tsx", [
      "export function FailedWebhooks() {",
      "  const { data = [] } = useFailures({ last: \"24h\" });",
      "  if (data.length === 0) return <Empty title=\"Every webhook arrived today\" />;",
      "  return <FailureTable rows={data} />;",
      "}",
    ]),
  ],
  61: [
    added("src/lib/backoff.ts", [
      "const BASE_MS = 500;",
      "const MAX_MS = 60_000;",
      "",
      "export function backoff(attempt: number): number {",
      "  return Math.min(MAX_MS, BASE_MS * 2 ** attempt);",
      "}",
    ]),
    edited(
      "src/lib/stripe-webhook.ts",
      ["export async function deliver(hook: Webhook) {", "  await send(hook);", "}"],
      [
        "export async function deliver(hook: Webhook, attempt = 0) {",
        "  try {",
        "    await send(hook);",
        "  } catch (err) {",
        "    if (attempt >= 5) throw err;",
        "    await wait(backoff(attempt));",
        "    await deliver(hook, attempt + 1);",
        "  }",
        "}",
      ],
    ),
  ],
  57: [
    added("db/migrate/20261212_index_invoices_on_number.rb", [
      "class IndexInvoicesOnNumber < ActiveRecord::Migration[7.2]",
      "  def change",
      "    add_index :invoices, [:account_id, :number]",
      "  end",
      "end",
    ]),
    edited(
      "app/models/invoice.rb",
      [
        "class Invoice < ApplicationRecord",
        "  def self.search(account, query)",
        '    account.invoices.select { |i| i.number.include?(query) }',
        "  end",
        "end",
      ],
      [
        "class Invoice < ApplicationRecord",
        "  def self.search(account, query)",
        '    account.invoices.where("number LIKE ?", "#{sanitize_sql_like(query)}%").limit(50)',
        "  end",
        "end",
      ],
    ),
    edited(
      "src/components/InvoiceSearch.tsx",
      ["  const onChange = (q: string) => search(q);"],
      ["  const onChange = useDebounced((q: string) => search(q), 150);"],
    ),
  ],
  49: [
    edited(".nvmrc", ["24"], ["26"]),
    edited("package.json", ['  "engines": { "node": ">=24" },'], ['  "engines": { "node": ">=26" },']),
    edited(".github/workflows/ci.yml", ["          node-version: 24"], ["          node-version: 26"]),
  ],
  42: [
    edited(
      "src/lib/billing.ts",
      ["export function startPlan(plan: Plan) {", "  return subscribe(plan);", "}"],
      [
        "const TRIAL_DAYS = 14;",
        "",
        "export function startPlan(plan: Plan) {",
        "  return subscribe(plan, { trialDays: TRIAL_DAYS });",
        "}",
      ],
    ),
  ],
  38: [
    edited(
      "src/settings/ProfileForm.tsx",
      ["export function ProfileForm() {", "  const [name, setName] = useState(user.name);", "  return <LegacyForm onSubmit={save} />;", "}"],
      ["export function ProfileForm() {", "  const form = useForm({ name: user.name });", "  return <Form form={form} onSubmit={save} />;", "}"],
    ),
  ],
  33: [
    added("src/components/SeatUsage.tsx", [
      "export function SeatUsage({ used, total }: { used: number; total: number }) {",
      "  return <Meter value={used} max={total} label={`${used} of ${total} seats used`} />;",
      "}",
    ]),
    edited("src/pages/plan.tsx", ["      <PlanCard plan={plan} />"], ["      <PlanCard plan={plan} />", "      <SeatUsage used={seats.used} total={plan.seats} />"]),
  ],
};
