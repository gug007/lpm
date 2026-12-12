use super::*;
use serde_json::json;

fn codex_cache(models: Value) -> String {
    json!({ "fetched_at": "2026-12-12T05:55:58Z", "client_version": "0.174.0", "models": models })
        .to_string()
}

#[test]
fn codex_models_follow_the_cache_order_with_their_own_levels_and_speed() {
    let text = codex_cache(json!([
        {
            "slug": "gpt-6.2-astra", "display_name": "GPT-6.2-Astra", "visibility": "list",
            "priority": 2,
            "supported_reasoning_levels": [{ "effort": "low" }, { "effort": "high" }],
            "service_tiers": [{ "id": "priority", "name": "Fast" }]
        },
        {
            "slug": "gpt-7-nova", "display_name": "GPT-7 Nova", "visibility": "list",
            "priority": 1,
            "supported_reasoning_levels": [{ "effort": "medium" }, { "effort": "ultra" }],
            "additional_speed_tiers": ["fast"]
        },
        {
            "slug": "codex-auto-review", "display_name": "Codex Auto Review",
            "visibility": "hide", "priority": 3
        }
    ]));
    let models = parse_codex(&text).unwrap();
    assert_eq!(
        models,
        vec![
            AgentModel {
                value: "gpt-7-nova".into(),
                label: "GPT-7 Nova".into(),
                efforts: Some(vec!["medium".into(), "ultra".into()]),
                fast: true,
                hidden: false,
            },
            AgentModel {
                value: "gpt-6.2-astra".into(),
                label: "GPT-6.2 Astra".into(),
                efforts: Some(vec!["low".into(), "high".into()]),
                fast: true,
                hidden: false,
            },
            AgentModel {
                value: "codex-auto-review".into(),
                label: "Codex Auto Review".into(),
                efforts: None,
                fast: false,
                hidden: true,
            },
        ]
    );
}

#[test]
fn codex_drops_rows_it_cannot_pass_on_and_a_list_with_nothing_to_offer() {
    let text = codex_cache(json!([
        { "slug": "gpt 6; rm -rf", "display_name": "Bad", "visibility": "list" },
        { "slug": "gpt-6-sol", "visibility": "list",
          "supported_reasoning_levels": [{ "effort": "High" }, { "effort": "low" }] }
    ]));
    let models = parse_codex(&text).unwrap();
    assert_eq!(models.len(), 1);
    assert_eq!(models[0].label, "gpt-6-sol");
    assert_eq!(models[0].efforts, Some(vec!["low".to_string()]));

    let hidden_only = codex_cache(json!([{ "slug": "gpt-reserve", "visibility": "hide" }]));
    assert_eq!(parse_codex(&hidden_only), None);
    assert_eq!(parse_codex("not json"), None);
    assert_eq!(parse_codex(r#"{"models": "nope"}"#), None);
}

#[test]
fn tidy_label_spaces_a_version_from_its_tier_only() {
    assert_eq!(tidy_label("GPT-6.2-Sol"), "GPT-6.2 Sol");
    assert_eq!(tidy_label("GPT-6-Astra"), "GPT-6 Astra");
    assert_eq!(tidy_label("GPT-6.1 Terra"), "GPT-6.1 Terra");
    assert_eq!(tidy_label("GPT-Reserve"), "GPT-Reserve");
    assert_eq!(tidy_label("GPT-5.4-mini"), "GPT-5.4 mini");
}

#[test]
fn claude_usage_lists_families_with_new_ones_first() {
    let out = "Current model: `Opus 5.5` (effort: xhigh)\n\
        Usage: /model <name>. Available: sonnet, opus, haiku, fable, mythos, best, \
        sonnet[1m], opus[1m], fable[1m], opusplan, default, or a full model ID.\n";
    let values: Vec<String> = parse_claude_usage(out)
        .unwrap()
        .into_iter()
        .map(|m| format!("{}={}", m.value, m.label))
        .collect();
    assert_eq!(
        values,
        [
            "mythos=Mythos",
            "fable=Fable",
            "opus=Opus",
            "sonnet=Sonnet",
            "haiku=Haiku"
        ]
    );
}

#[test]
fn claude_usage_without_a_list_reads_as_unknown() {
    assert_eq!(
        parse_claude_usage("error: unknown option '--no-session-persistence'"),
        None
    );
    assert_eq!(
        parse_claude_usage("Available: best, default, or a full model ID."),
        None
    );
}
