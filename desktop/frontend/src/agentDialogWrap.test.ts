import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";

const RULE = "─".repeat(80);
const HINT = "  ↑/↓ to navigate · enter to select · esc to cancel";

// Captured from Claude Code 2.1.357 in an 80-column pane (2026-12-24).
const asks = (tab: string, question: string[], options: string[]) =>
  parseAgentDialog([RULE, "", `  Ask · ${tab}`, "", ...question, "", ...options, "", HINT], 80)!;

const answers = (dialog: ReturnType<typeof asks>) => dialog.options.slice(0, 2).map((o) => [o.label, o.description]);

describe("an answer the terminal wrapped", () => {
  it("keeps a short label apart from the path or link under it", () => {
    const dialog = asks("Entry", ["  Which file starts the server?"], [
      "  ❯ 1. src/api.js",
      "       packages/storefront/src/server/api/checkout/payment-methods/index.js",
      "    2. worker",
      "       https://github.com/acme/storefront/blob/main/packages/worker/src/index.",
      "       ts",
      "    3. Type something else",
    ]);
    expect(answers(dialog)).toEqual([
      ["src/api.js", "packages/storefront/src/server/api/checkout/payment-methods/index.js"],
      ["worker", "https://github.com/acme/storefront/blob/main/packages/worker/src/index.ts"],
    ]);
  });

  it("joins a path longer than its row without a space", () => {
    const dialog = asks("Path", ["  Which file?"], [
      "  ❯ 1. /Users/Shared/storefront/packages/checkout/src/components/payment/provi",
      "       ders/stripe/StripePaymentElementContainer.tsx",
      "       The container",
      "    2. src/api.js",
      "       The server",
      "    3. Type something else",
    ]);
    expect(answers(dialog)).toEqual([
      [
        "/Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe/StripePaymentElementContainer.tsx",
        "The container",
      ],
      ["src/api.js", "The server"],
    ]);
  });

  it("joins Chinese by the columns it takes", () => {
    const dialog = asks(
      "数据库",
      [
        "  │ 我们应该如何将登录系统迁移到新的令牌，同时不让任何正在付款的用户在中途被迫",
        "  │ 退出登录？请选择一个最适合我们团队目前情况的方案，因为以后很难更改",
      ],
      [
        "  ❯ 1. 在未来一周内逐步推出新的令牌，并让所有已登录的设备继续正常工作，直到全",
        "       部迁移完成为止",
        "       使用现有的会话表，在新令牌推出期间保持每个已登录的设备都能正常工作，整",
        "       个过程大约需要一周时间",
        "    2. 星期日晚上一次性切换",
        "       流量最低的时候",
        "    3. Type something else",
      ],
    );
    expect(dialog.question).toBe(
      "我们应该如何将登录系统迁移到新的令牌，同时不让任何正在付款的用户在中途被迫退出登录？请选择一个最适合我们团队目前情况的方案，因为以后很难更改",
    );
    expect(answers(dialog)).toEqual([
      [
        "在未来一周内逐步推出新的令牌，并让所有已登录的设备继续正常工作，直到全部迁移完成为止",
        "使用现有的会话表，在新令牌推出期间保持每个已登录的设备都能正常工作，整个过程大约需要一周时间",
      ],
      ["星期日晚上一次性切换", "流量最低的时候"],
    ]);
  });

  it("joins Japanese beside its boxes", () => {
    const dialog = asks("移行", ["  どの方法で移行しますか？"], [
      "  ❯ 1. [ ] 来週から少しずつ新しいトークンに切り替えて既存のデバイスはすべてロ",
      "           グインしたままにしておく",
      "           およそ一週間かかります",
      "    2. [ ] 日曜の夜に一度に切り替える",
      "           利用者が最も少ない時間です",
      "    3. [ ] Type something else",
      "       Submit",
    ]);
    expect(answers(dialog)).toEqual([
      ["来週から少しずつ新しいトークンに切り替えて既存のデバイスはすべてログインしたままにしておく", "およそ一週間かかります"],
      ["日曜の夜に一度に切り替える", "利用者が最も少ない時間です"],
    ]);
  });

  it("joins a folder too long for its row in a dialog without numbers", () => {
    const dialog = parseAgentDialog(
      [
        RULE,
        " Accessing workspace:",
        "",
        " /Users/Shared/storefront/packages/checkout/src/components/payment/providers/str",
        " ipe",
        "",
        " Quick safety check: Is this a project you created or one you trust? (Like your",
        " own code, or work from your team).",
        "",
        " ❯ No, exit",
        "   Yes, I trust this folder",
        "",
        " Enter to confirm · Esc to cancel",
      ],
      80,
    )!;
    expect(dialog.question).toBe("Accessing workspace:");
    expect(dialog.details).toEqual([
      "/Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe",
      "Quick safety check: Is this a project you created or one you trust? (Like your own code, or work from your team).",
    ]);
  });

  it("keeps the space where a permission's row broke between two words at the edge", () => {
    const dialog = parseAgentDialog(
      [
        RULE,
        " Bash command",
        "",
        " rm -rf build dist node_modules/.cache",
        "",
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. Yes, and always allow access to /Users/Shared/lpm-qa/cq/a/storefront from",
        "      this project",
        "   3. No",
        "",
        " tab to amend · esc to cancel",
      ],
      80,
    )!;
    expect(dialog.options[1].label).toBe(
      "Yes, and always allow access to /Users/Shared/lpm-qa/cq/a/storefront from this project",
    );
  });
});
