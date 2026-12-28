//! A workflow Claude Code runs (its Workflow tool) works in the background on
//! agents of its own: its call is back at once, and the session hears how it
//! ended in a `<task-notification>`. Meanwhile its run's folder,
//! <session>/subagents/workflows/<run>/, holds journal.jsonl, a line as each
//! agent starts and as each is back, beside each agent's transcript, so its
//! card and the agents' list say how far it has got.
use crate::agent_conversation::{str_of, AgentRun, ToolCall, What};
use crate::agent_conversation_background::AWAY;
use crate::agent_conversation_subagent::{moment, quiet_since, Tail, LOOK_AGAIN};
use crate::agent_conversation_tools::one_line;
use crate::claude_runner::Runner;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};

pub(crate) const KIND: &str = "workflow";

/// The call as it starts, named as the call, its script or the script's file
/// names the workflow.
pub(crate) fn started(input: &Value) -> ToolCall {
    let mut call = ToolCall::new(What::Other, "Running workflow", name(input)).then("Ran workflow");
    call.agent = Some(AgentRun {
        kind: KIND.into(),
        ..AgentRun::default()
    });
    call
}

fn name(input: &Value) -> String {
    let named = str_of(input, "name");
    if !named.is_empty() {
        return one_line(named);
    }
    if let Some(name) = script_name(str_of(input, "script")) {
        return one_line(name);
    }
    let path = Path::new(str_of(input, "scriptPath"));
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or_default();
    one_line(stem.split_once("-wf_").map_or(stem, |(name, _)| name))
}

/// `name` in the script's `export const meta = { name: '…' }`.
fn script_name(script: &str) -> Option<&str> {
    let meta = &script[script.find("export const meta")?..];
    let mut from = 0;
    while let Some(at) = meta[from..].find("name") {
        let start = from + at;
        from = start + "name".len();
        let before = meta[..start].chars().next_back();
        if before.is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '$') {
            continue;
        }
        let after = meta[from..].trim_start_matches(['"', '\'']).trim_start();
        let Some(value) = after.strip_prefix(':').map(str::trim_start) else {
            continue;
        };
        let quote = value
            .chars()
            .next()
            .filter(|c| matches!(c, '\'' | '"' | '`'))?;
        let value = &value[1..];
        return Some(&value[..value.find(quote)?]);
    }
    None
}

/// The call came back saying the workflow runs on in the background.
pub(crate) fn launched(detail: &Value) -> bool {
    str_of(detail, "taskType") == "local_workflow"
}

/// The call once it's back: the workflow is away, under the name and run it
/// came back with.
pub(crate) fn went_away(call: &mut ToolCall, detail: &Value) {
    call.verb = "Started workflow".into();
    call.note = AWAY.into();
    let name = one_line(str_of(detail, "workflowName"));
    if !name.is_empty() {
        call.subject = name;
    }
    let run = str_of(detail, "runId");
    if let Some(agent) = call.agent.as_mut().filter(|_| plain(run)) {
        agent.workflow = run.into();
    }
}

/// An id that names a file or folder of its own and nothing above it.
fn plain(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// One workflow's run, read as its journal grows.
#[derive(Default)]
pub(crate) struct Run {
    journal: Option<PathBuf>,
    tail: Tail,
    looked: Option<Instant>,
    /// Each agent as it started: its id and what the workflow called it.
    agents: Vec<(String, String)>,
    back: HashSet<String>,
    /// The session that ran it ended without hearing back: it's gone, or
    /// nothing in the run was written for a long while. It's back at work once
    /// something is.
    pub(crate) ended: bool,
    wrote: Option<SystemTime>,
}

impl Run {
    /// Reads what the journal says since the last look, and at most every
    /// `LOOK_AGAIN` whether the run went quiet. `sent` is when its call was
    /// made.
    pub(crate) fn look(
        &mut self,
        transcript: &Path,
        run: &str,
        sent: Option<i64>,
        runner: &mut Runner,
    ) {
        let journal = self
            .journal
            .get_or_insert_with(|| {
                let folder = transcript.with_extension("").join("subagents");
                folder.join("workflows").join(run).join("journal.jsonl")
            })
            .clone();
        for line in self.tail.read(&journal).split(|&b| b == b'\n') {
            self.note(line);
        }
        if self.looked.is_some_and(|at| at.elapsed() < LOOK_AGAIN) {
            return;
        }
        self.looked = Some(Instant::now());
        self.wrote = self.written(&journal);
        let since = self.wrote.or_else(|| sent.and_then(moment));
        self.ended = quiet_since(since) || runner.left(transcript, since);
    }

    fn note(&mut self, line: &[u8]) {
        let Ok(record) = serde_json::from_slice::<Value>(line) else {
            return;
        };
        let id = str_of(&record, "agentId");
        if !plain(id) {
            return;
        }
        match str_of(&record, "type") {
            "started" if !self.agents.iter().any(|(known, _)| known == id) => {
                let label = one_line(str_of(&record, "label"));
                self.agents.push((id.into(), label));
            }
            "result" | "failed" | "error" => {
                self.back.insert(id.into());
            }
            _ => {}
        }
    }

    /// When the journal or an agent still at work was last written to.
    fn written(&self, journal: &Path) -> Option<SystemTime> {
        let folder = journal.parent().unwrap_or(journal);
        let working = self
            .working()
            .map(|(id, _)| folder.join(format!("agent-{id}.jsonl")));
        std::iter::once(journal.to_path_buf())
            .chain(working)
            .filter_map(|path| fs::metadata(path).and_then(|m| m.modified()).ok())
            .max()
    }

    /// Whether a look now could find more.
    pub(crate) fn moved(&self) -> bool {
        let journal = self.journal.as_deref();
        if journal.is_some_and(|journal| self.tail.behind(journal)) {
            return true;
        }
        if self.ended {
            return journal.and_then(|journal| self.written(journal)) != self.wrote;
        }
        self.looked.is_none_or(|at| at.elapsed() >= LOOK_AGAIN)
    }

    fn working(&self) -> impl Iterator<Item = &(String, String)> {
        self.agents.iter().filter(|(id, _)| !self.back.contains(id))
    }

    /// "2 working, 1 back · review-auth": how many of its agents are at work
    /// and back, and the newest at work.
    pub(crate) fn now(&self) -> String {
        if self.agents.is_empty() {
            return String::new();
        }
        let working = self.working().count();
        let back = self.agents.len() - working;
        let tally = [(working, "working"), (back, "back")]
            .iter()
            .filter(|(n, _)| *n > 0)
            .map(|(n, state)| format!("{n} {state}"))
            .collect::<Vec<_>>()
            .join(", ");
        match self.working().last() {
            Some((_, label)) if !label.is_empty() => format!("{tally} · {label}"),
            _ => tally,
        }
    }
}

#[cfg(test)]
#[path = "agent_conversation_workflow_tests.rs"]
mod tests;
