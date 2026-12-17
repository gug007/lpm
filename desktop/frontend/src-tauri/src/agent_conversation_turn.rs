//! What each turn ran on and what it took: the model and level that answered
//! its prompt and the tokens its replies used, kept on the prompt. And how much
//! of the session's context window its newest reply took up.
use crate::agent_conversation::{str_of, Body, Item};
use crate::agent_usage::{value_u64, TokenUsage};
use crate::agent_usage_claude::claude_tokens;
use crate::agent_usage_codex::codex_tokens;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub(crate) struct Turn {
    /// As the transcript names it: `claude-fable-5-2`, `gpt-6-astra`.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) model: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) effort: String,
    /// Added up over the turn's replies, priced as the usage view prices them.
    #[serde(skip_serializing_if = "no_tokens")]
    pub(crate) tokens: TokenUsage,
    #[serde(skip_serializing_if = "crate::agent_conversation::is_false")]
    pub(crate) fast: bool,
}

fn no_tokens(tokens: &TokenUsage) -> bool {
    tokens.is_empty()
}

/// How much of the context window the newest reply took up. `window` when the
/// transcript says how big it is (Codex does, Claude doesn't).
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub(crate) struct Context {
    pub(crate) used: u64,
    pub(crate) window: Option<u64>,
}

/// The turn being read, written onto its prompt as it goes.
#[derive(Default)]
pub(crate) struct TurnTally {
    /// Where the turn's prompt is among the entries.
    prompt: Option<usize>,
    /// What the session runs on: a turn keeps it until a reply says otherwise.
    model: String,
    effort: String,
    fast: bool,
    /// Each reply's tokens, by the reply: a reply is written in several records
    /// that each repeat its usage so far.
    replies: HashMap<String, TokenUsage>,
    context: Option<Context>,
    /// The session's total as of the last Codex count.
    codex_total: Option<TokenUsage>,
}

impl TurnTally {
    /// A prompt was just added at `at`: what comes next is its turn's.
    pub(crate) fn started(&mut self, at: usize) {
        self.prompt = Some(at);
        self.replies.clear();
    }

    /// An entry was put in at `to`, ahead of those that follow.
    pub(crate) fn inserted(&mut self, to: usize) {
        if let Some(at) = self.prompt.as_mut().filter(|at| **at >= to) {
            *at += 1;
        }
    }

    /// Entries from `len` on were taken away.
    pub(crate) fn cut(&mut self, len: usize) {
        if self.prompt.is_some_and(|at| at >= len) {
            self.prompt = None;
            self.replies.clear();
        }
    }

    /// A Claude reply's record: what it ran on and has used. Claude writes the
    /// level each turn ran at beside the session's own.
    pub(crate) fn claude_reply(&mut self, record: &Value, message: &Value) {
        let effort = ["perTurnEffort", "effort"]
            .iter()
            .map(|key| str_of(record, key))
            .find(|effort| !effort.is_empty())
            .unwrap_or_default();
        self.ran_on(str_of(message, "model"), effort);
        let Some(usage) = message.get("usage") else {
            return;
        };
        let tokens = claude_tokens(usage);
        self.fast = str_of(usage, "speed") == "fast";
        let reply = message.get("id").and_then(Value::as_str);
        let reply = reply.unwrap_or_else(|| str_of(record, "uuid"));
        self.used(reply.to_string(), tokens);
        self.context = Some(Context {
            used: tokens.total_tokens,
            window: None,
        });
    }

    /// An OpenCode answer so far: the model and variant that writes it, and what
    /// it used once it's over.
    pub(crate) fn opencode_reply(&mut self, id: &str, answer: &Value) {
        let model = answer.get("model").unwrap_or(&Value::Null);
        self.ran_on(str_of(model, "id"), "");
        let variant = str_of(model, "variant");
        self.effort = match variant {
            "default" => String::new(),
            variant => variant.to_string(),
        };
        if let Some(tokens) = answer.get("tokens") {
            self.used(id.to_string(), opencode_tokens(tokens));
        }
    }

    /// Codex says what a turn runs on before its prompt.
    pub(crate) fn codex_context(&mut self, payload: &Value) {
        self.ran_on(str_of(payload, "model"), str_of(payload, "effort"));
    }

    /// A Codex `token_count`: the reply it follows, unless it only repeats the
    /// last one, which Codex does whenever the plan limits refresh.
    pub(crate) fn codex_count(&mut self, info: &Value) {
        let Some(last) = info.get("last_token_usage") else {
            return;
        };
        let total = info.get("total_token_usage").map(codex_tokens);
        if total.is_some() && total == self.codex_total {
            return;
        }
        self.codex_total = total;
        let tokens = codex_tokens(last);
        let reply = format!("codex:{}", self.replies.len());
        self.used(reply, tokens);
        self.context = Some(Context {
            used: value_u64(last, "total_tokens"),
            window: info.get("model_context_window").and_then(Value::as_u64),
        });
    }

    fn ran_on(&mut self, model: &str, effort: &str) {
        if !model.is_empty() {
            self.model = model.to_string();
        }
        if !effort.is_empty() {
            self.effort = effort.to_string();
        }
    }

    /// Reply `id` has used `tokens` so far. A record that says less than an
    /// earlier one of the same reply is older news.
    fn used(&mut self, id: String, tokens: TokenUsage) {
        let known = self.replies.entry(id).or_default();
        if tokens.output_tokens >= known.output_tokens {
            *known = tokens;
        }
    }

    pub(crate) fn context(&self) -> Option<Context> {
        self.context
    }

    /// The turn so far, onto the entry it opened with.
    pub(crate) fn write(&self, items: &mut [Item]) {
        let Some(Item {
            body:
                Body::Prompt { turn, .. } | Body::Teammate { turn, .. } | Body::Notice { turn, .. },
            ..
        }) = self.prompt.and_then(|at| items.get_mut(at))
        else {
            return;
        };
        let mut tokens = TokenUsage::default();
        for used in self.replies.values() {
            tokens.add(*used);
        }
        let now = Turn {
            model: self.model.clone(),
            effort: self.effort.clone(),
            tokens,
            fast: self.fast,
        };
        *turn = (now != Turn::default()).then_some(now);
    }
}

/// OpenCode counts what it read from its cache, and wrote to it, apart.
pub(crate) fn opencode_tokens(used: &Value) -> TokenUsage {
    let cache = used.get("cache").unwrap_or(&Value::Null);
    let (read, write) = (value_u64(cache, "read"), value_u64(cache, "write"));
    let cached = read.saturating_add(write);
    let input = value_u64(used, "input").saturating_add(cached);
    let reasoning = value_u64(used, "reasoning");
    let output = value_u64(used, "output").saturating_add(reasoning);
    TokenUsage {
        input_tokens: input,
        cached_input_tokens: cached,
        cache_creation_input_tokens: write,
        cache_creation_1h_input_tokens: 0,
        cache_read_input_tokens: read,
        output_tokens: output,
        reasoning_tokens: reasoning,
        total_tokens: input.saturating_add(output),
    }
}

#[cfg(test)]
#[path = "agent_conversation_turn_tests.rs"]
mod tests;
