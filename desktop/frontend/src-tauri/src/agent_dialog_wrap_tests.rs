// The cases of src/agentDialogWrap.test.ts: an answer the terminal wrapped.
// Captured from Claude Code 2.1.357 in an 80-column pane (2026-12-24).
use super::*;

const RULE: &str =
    "────────────────────────────────────────────────────────────────────────────────";
const HINT: &str = "  ↑/↓ to navigate · enter to select · esc to cancel";

fn asks(tab: &str, question: &[&str], options: &[&str]) -> AgentDialog {
    let tab = format!("  Ask · {tab}");
    let mut rows = vec![RULE, "", &tab, ""];
    rows.extend(question);
    rows.push("");
    rows.extend(options);
    rows.extend(["", HINT]);
    parse(&rows, 80).unwrap()
}

fn answers(dialog: &AgentDialog) -> Vec<(&str, &str)> {
    dialog.options[..2]
        .iter()
        .map(|o| (o.label.as_str(), o.description.as_str()))
        .collect()
}

#[test]
fn keeps_a_short_label_apart_from_the_path_or_link_under_it() {
    let dialog = asks(
        "Entry",
        &["  Which file starts the server?"],
        &[
            "  ❯ 1. src/api.js",
            "       packages/storefront/src/server/api/checkout/payment-methods/index.js",
            "    2. worker",
            "       https://github.com/acme/storefront/blob/main/packages/worker/src/index.",
            "       ts",
            "    3. Type something else",
        ],
    );
    assert_eq!(
        answers(&dialog),
        [
            (
                "src/api.js",
                "packages/storefront/src/server/api/checkout/payment-methods/index.js"
            ),
            (
                "worker",
                "https://github.com/acme/storefront/blob/main/packages/worker/src/index.ts"
            ),
        ]
    );
}

#[test]
fn joins_a_path_longer_than_its_row_without_a_space() {
    let dialog = asks(
        "Path",
        &["  Which file?"],
        &[
            "  ❯ 1. /Users/Shared/storefront/packages/checkout/src/components/payment/provi",
            "       ders/stripe/StripePaymentElementContainer.tsx",
            "       The container",
            "    2. src/api.js",
            "       The server",
            "    3. Type something else",
        ],
    );
    assert_eq!(
        answers(&dialog),
        [
            (
                "/Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe/StripePaymentElementContainer.tsx",
                "The container"
            ),
            ("src/api.js", "The server"),
        ]
    );
}

#[test]
fn joins_chinese_by_the_columns_it_takes() {
    let dialog = asks(
        "数据库",
        &[
            "  │ 我们应该如何将登录系统迁移到新的令牌，同时不让任何正在付款的用户在中途被迫",
            "  │ 退出登录？请选择一个最适合我们团队目前情况的方案，因为以后很难更改",
        ],
        &[
            "  ❯ 1. 在未来一周内逐步推出新的令牌，并让所有已登录的设备继续正常工作，直到全",
            "       部迁移完成为止",
            "       使用现有的会话表，在新令牌推出期间保持每个已登录的设备都能正常工作，整",
            "       个过程大约需要一周时间",
            "    2. 星期日晚上一次性切换",
            "       流量最低的时候",
            "    3. Type something else",
        ],
    );
    assert_eq!(
        dialog.question,
        "我们应该如何将登录系统迁移到新的令牌，同时不让任何正在付款的用户在中途被迫退出登录？请选择一个最适合我们团队目前情况的方案，因为以后很难更改"
    );
    assert_eq!(
        answers(&dialog),
        [
            (
                "在未来一周内逐步推出新的令牌，并让所有已登录的设备继续正常工作，直到全部迁移完成为止",
                "使用现有的会话表，在新令牌推出期间保持每个已登录的设备都能正常工作，整个过程大约需要一周时间"
            ),
            ("星期日晚上一次性切换", "流量最低的时候"),
        ]
    );
}

#[test]
fn joins_japanese_beside_its_boxes() {
    let dialog = asks(
        "移行",
        &["  どの方法で移行しますか？"],
        &[
            "  ❯ 1. [ ] 来週から少しずつ新しいトークンに切り替えて既存のデバイスはすべてロ",
            "           グインしたままにしておく",
            "           およそ一週間かかります",
            "    2. [ ] 日曜の夜に一度に切り替える",
            "           利用者が最も少ない時間です",
            "    3. [ ] Type something else",
            "       Submit",
        ],
    );
    assert_eq!(
        answers(&dialog),
        [
            (
                "来週から少しずつ新しいトークンに切り替えて既存のデバイスはすべてログインしたままにしておく",
                "およそ一週間かかります"
            ),
            ("日曜の夜に一度に切り替える", "利用者が最も少ない時間です"),
        ]
    );
}

#[test]
fn keeps_the_space_where_a_permissions_row_broke_between_two_words() {
    let rows = [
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
    ];
    assert_eq!(
        parse(&rows, 80).unwrap().options[1].label,
        "Yes, and always allow access to /Users/Shared/lpm-qa/cq/a/storefront from this project"
    );
}

#[test]
fn joins_a_folder_too_long_for_its_row_in_a_dialog_without_numbers() {
    let rows = [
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
    ];
    let dialog = parse(&rows, 80).unwrap();
    assert_eq!(dialog.question, "Accessing workspace:");
    assert_eq!(
        dialog.details,
        [
            "/Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe",
            "Quick safety check: Is this a project you created or one you trust? (Like your own code, or work from your team).",
        ]
    );
}
