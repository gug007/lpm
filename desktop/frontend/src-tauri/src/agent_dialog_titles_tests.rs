// The cases of src/agentDialog.test.ts on src/agentDialogTitles.fixtures.ts:
// dialogs whose question, what it is about, or answers take more than one row.
use super::*;

const CLAUDE_FETCH_FROM_AGENT: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────",
    " Fetch · from the web-fetch agent                    ctrl+x r to report unwanted prompt",
    " Claude wants to fetch content from example.com",
    "",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    " url: https://example.com/",
    " prompt: What is the exact text of the page heading?",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    "",
    " Rule WebFetch from project local settings says to ask.",
    " /permissions to update rules",
    "",
    " Do you want to allow Claude to fetch this content?",
    " ❯ 1. Yes",
    "   2. Yes, and don't ask again for example.com",
    "   3. No, and tell Claude what to do differently (esc)",
];

const CLAUDE_CREATE_LONG_NAME: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    " Create file",
    " docs/notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    "  1 hello",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    " Do you want to create",
    " notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md?",
    " ❯ 1. Yes",
    "   2. Yes, and switch to accept edits (auto-approve file edits and common file",
    "      commands) for this session (shift+tab)",
    "   3. No",
    "",
    " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

const CLAUDE_MCP_TOOL: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    " Tool use",
    " asker — Ask Color Tool: (MCP)",
    "",
    " About the asker — Ask Color Tool:",
    " │ Ask the user for their favourite colour.",
    "",
    " Do you want to proceed?",
    " ❯ 1. Yes",
    "   2. Yes, and don't ask again for asker — Ask Color commands in ~/.lpm…",
    "   3. No",
    "",
    " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

const CLAUDE_EDIT_DIFF: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────",
    " Edit file",
    " src/cart.js",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    "  1  export function total(items) {",
    "  2    let sum = 0;",
    "  3 -  for (const item of items) sum += item.price * item.qty;",
    "  4 -  return sum;",
    "  3 +  for (const item of items) {",
    "  4 +    if (item.qty === 0) continue;",
    "  5 +    sum += item.price * item.qty;",
    "  6 +  }",
    "  7 +  return Math.round(sum * 100) / 100;",
    "  8  }",
    "  9",
    " 10  export function addItem(cart, item) {",
    "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
    " Do you want to make this edit to cart.js?",
    " ❯ 1. Yes",
    "   2. Yes, and switch to accept edits (auto-approve file edits and common file",
    "      commands) for this session (shift+tab)",
    "   3. No",
    "",
    " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

const CLAUDE_ASK_LONG_TITLES: &[&str] = &[
    "────────────────────────────────────────────────────────────────────────────────────────",
    " ☐ Корзина",
    "",
    "Где хранить корзину покупателя?",
    "",
    "❯ 1. В localStorage браузера на устройстве самого покупателя без участия сервера",
    "     Корзина переживёт перезагрузку страницы, но не появится на другом устройстве",
    "     покупателя",
    "  2. В базе данных на сервере, привязанной к учётной записи покупателя",
    "     Работает на всех устройствах, но гостям без входа корзина недоступна вовсе",
    "  3. В cookie с подписью сервера, которую браузер отправляет с каждым запросом",
    "     Реализуется быстро, но cookie ограничена 4 КБ, и большая корзина в неё не влезет",
    "  4. Type something.",
    "────────────────────────────────────────────────────────────────────────────────────────",
    "  5. Chat about this",
    "",
    "Enter to select · ↑/↓ to navigate · Esc to cancel",
];

#[test]
fn takes_the_question_under_a_fetchs_prompt_and_drops_the_hint_beside_its_title() {
    let dialog = parse(CLAUDE_FETCH_FROM_AGENT, 88).unwrap();
    assert_eq!(
        dialog.question,
        "Do you want to allow Claude to fetch this content?"
    );
    assert_eq!(
        dialog.details,
        [
            "Fetch · from the web-fetch agent",
            "Claude wants to fetch content from example.com",
            "url: https://example.com/",
        ]
    );
}

#[test]
fn keeps_a_questions_first_row_when_the_file_name_wrapped_under_it() {
    let dialog = parse(CLAUDE_CREATE_LONG_NAME, 80).unwrap();
    assert_eq!(
        dialog.question,
        "Do you want to create notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md?"
    );
}

#[test]
fn takes_an_mcp_tools_question_not_its_description() {
    let dialog = parse(CLAUDE_MCP_TOOL, 80).unwrap();
    assert_eq!(dialog.question, "Do you want to proceed?");
}

#[test]
fn reads_an_edit_asked_before_its_call_was_known() {
    let dialog = parse(CLAUDE_EDIT_DIFF, 80).unwrap();
    assert_eq!(dialog.question, "Do you want to make this edit to cart.js?");
    assert_eq!(
        dialog.details,
        [
            "Edit file",
            "src/cart.js",
            "1  export function total(items) {"
        ]
    );
}

#[test]
fn keeps_a_description_apart_from_a_title_near_the_edge() {
    let dialog = parse(CLAUDE_ASK_LONG_TITLES, 88).unwrap();
    let read: Vec<(&str, &str)> = dialog.options[..3]
        .iter()
        .map(|o| (o.label.as_str(), o.description.as_str()))
        .collect();
    assert_eq!(
        read,
        [
            (
                "В localStorage браузера на устройстве самого покупателя без участия сервера",
                "Корзина переживёт перезагрузку страницы, но не появится на другом устройстве покупателя",
            ),
            (
                "В базе данных на сервере, привязанной к учётной записи покупателя",
                "Работает на всех устройствах, но гостям без входа корзина недоступна вовсе",
            ),
            (
                "В cookie с подписью сервера, которую браузер отправляет с каждым запросом",
                "Реализуется быстро, но cookie ограничена 4 КБ, и большая корзина в неё не влезет",
            ),
        ]
    );
}
