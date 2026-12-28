use super::cut_short::{cut_short_in, REPORTED_AFTER_MS};
use super::*;

fn window(records: &[&str]) -> String {
    records.iter().map(|r| format!("{r}\n")).collect()
}

const PROMPT: &str = r#"{"type":"user","message":{"role":"user","content":"fix the bug"}}"#;
const REQUEST: &str = r#"{"type":"api-request","timestamp":"2026-11-04T17:35:47.526Z"}"#;
const THINKING: &str = r#"{"type":"assistant","message":{"stop_reason":null,"content":[{"type":"thinking","thinking":"…"}]}}"#;
const TOOL_USE: &str = r#"{"type":"assistant","message":{"stop_reason":"tool_use","content":[{"type":"tool_use","name":"Bash"}]}}"#;
const TOOL_RESULT: &str = r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","content":"ok"}]}}"#;
const ANSWER: &str = r#"{"type":"assistant","message":{"stop_reason":"end_turn","content":[{"type":"text","text":"Done."}]}}"#;
const STOP_SUMMARY: &str = r#"{"type":"system","subtype":"stop_hook_summary"}"#;
const TURN_DURATION: &str = r#"{"type":"system","subtype":"turn_duration"}"#;
const METADATA: [&str; 5] = [
    r#"{"type":"last-prompt"}"#,
    r#"{"type":"mode"}"#,
    r#"{"type":"permission-mode"}"#,
    r#"{"type":"attachment"}"#,
    r#"{"type":"ai-title"}"#,
];

// Claude 2.1.318, a fullscreen view scrolled away: a turn writing one long
// answer drew nothing and reported nothing for 40 s, and the sweep dropped it.
#[test]
fn a_turn_still_thinking_or_writing_goes_on() {
    assert_eq!(verdict(&window(&[PROMPT])), Some(true));
    assert_eq!(verdict(&window(&[PROMPT, REQUEST])), Some(true));
    assert_eq!(verdict(&window(&[PROMPT, REQUEST, THINKING])), Some(true));
    let mut tail = vec![PROMPT, REQUEST];
    tail.extend(METADATA);
    assert_eq!(verdict(&window(&tail)), Some(true), "metadata says nothing");
}

// Claude carries on by itself after a reply cut at the output limit.
#[test]
fn a_reply_cut_off_at_its_limit_goes_on() {
    let cut_off = r#"{"type":"assistant","message":{"stop_reason":"max_tokens"}}"#;
    assert_eq!(verdict(&window(&[PROMPT, cut_off])), Some(true));
}

#[test]
fn a_turn_running_a_tool_or_reading_its_result_goes_on() {
    assert_eq!(verdict(&window(&[PROMPT, TOOL_USE])), Some(true));
    assert_eq!(
        verdict(&window(&[PROMPT, TOOL_USE, TOOL_RESULT])),
        Some(true)
    );
}

#[test]
fn a_finished_turn_is_over() {
    assert_eq!(verdict(&window(&[PROMPT, ANSWER])), Some(false));
    assert_eq!(
        verdict(&window(&[PROMPT, ANSWER, STOP_SUMMARY, TURN_DURATION])),
        Some(false)
    );
    let refused = r#"{"type":"assistant","message":{"stop_reason":"refusal"}}"#;
    assert_eq!(verdict(&window(&[PROMPT, refused])), Some(false));
    let mut tail = vec![PROMPT, ANSWER, TURN_DURATION];
    tail.extend(METADATA);
    assert_eq!(verdict(&window(&tail)), Some(false));
}

// Esc wrote these within 60 ms of the key, mid-answer and mid-tool.
#[test]
fn an_interrupted_turn_is_over() {
    let mid_answer = r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user]"}]}}"#;
    let mid_tool = r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user for tool use]"}]}}"#;
    let rejected = r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","content":"User rejected tool use"}]}}"#;
    assert_eq!(
        verdict(&window(&[PROMPT, THINKING, mid_answer])),
        Some(false)
    );
    assert_eq!(
        verdict(&window(&[PROMPT, TOOL_USE, rejected, mid_tool])),
        Some(false)
    );
    let plain =
        r#"{"type":"user","message":{"role":"user","content":"[Request interrupted by user]"}}"#;
    assert_eq!(verdict(&window(&[PROMPT, plain])), Some(false));
}

#[test]
fn a_sub_agents_records_and_claudes_own_notes_say_nothing() {
    let sidechain =
        r#"{"type":"assistant","isSidechain":true,"message":{"stop_reason":"end_turn"}}"#;
    let meta = r#"{"type":"user","isMeta":true,"message":{"role":"user","content":"<local-command-caveat>"}}"#;
    assert_eq!(verdict(&window(&[PROMPT, TOOL_USE, sidechain])), Some(true));
    assert_eq!(verdict(&window(&[PROMPT, ANSWER, meta])), Some(false));
}

// Anything else falls back to judging the pane by its silence, as before.
#[test]
fn a_transcript_that_says_nothing_decides_nothing() {
    assert_eq!(verdict(""), None);
    assert_eq!(verdict(&window(&METADATA)), None);
    assert_eq!(
        verdict(&window(&[r#"{"type":"system","subtype":"api_error"}"#])),
        None
    );
    assert_eq!(verdict("not json\n"), None);
    assert_eq!(verdict(PROMPT), None, "a record still being written");
}

// Claude 2.1.318 after a manual /compact: what it writes starts no turn, so the
// turn before it still speaks (on /model, /effort and /clear alike).
#[test]
fn a_slash_command_and_what_it_printed_say_nothing() {
    let typed = r#"{"type":"user","message":{"role":"user","content":"/compact"}}"#;
    let summary = r#"{"type":"user","isCompactSummary":true,"isVisibleInTranscriptOnly":true,"message":{"role":"user","content":"This session is being continued from a previous conversation"}}"#;
    let name = r#"{"type":"user","message":{"role":"user","content":"<command-name>/compact</command-name>"}}"#;
    let printed = r#"{"type":"user","message":{"role":"user","content":"<local-command-stdout>Compacted</local-command-stdout>"}}"#;
    let reminder = r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"<system-reminder>…</system-reminder>"}]}}"#;
    let bash =
        r#"{"type":"user","message":{"role":"user","content":"<bash-input>ls</bash-input>"}}"#;
    let orphan = r#"{"type":"user","queueTranscriptOnly":true,"message":{"role":"user","content":"<task-notification>shell exited</task-notification>"}}"#;
    let tail = [
        PROMPT,
        ANSWER,
        TURN_DURATION,
        typed,
        summary,
        name,
        printed,
        reminder,
        bash,
        orphan,
    ];
    assert_eq!(verdict(&window(&tail)), Some(false));
    let skill = r#"{"type":"user","message":{"role":"user","content":"<command-message>review</command-message>"}}"#;
    assert_eq!(
        verdict(&window(&[TURN_DURATION, skill, REQUEST])),
        Some(true),
        "a skill's turn shows its request"
    );
}

// A background task reporting back starts a turn only when Claude queries for
// it, which it records right away.
#[test]
fn what_wakes_a_session_goes_on() {
    let notification = r#"{"type":"user","message":{"role":"user","content":"<task-notification>build finished</task-notification>"}}"#;
    let image_first = r#"{"type":"user","message":{"role":"user","content":[{"type":"image"},{"type":"text","text":"what is this"}]}}"#;
    assert_eq!(
        verdict(&window(&[ANSWER, TURN_DURATION, notification])),
        Some(false)
    );
    assert_eq!(
        verdict(&window(&[ANSWER, TURN_DURATION, notification, REQUEST])),
        Some(true)
    );
    assert_eq!(
        verdict(&window(&[ANSWER, TURN_DURATION, image_first])),
        Some(true)
    );
}

// Esc before the answer's first word left the transcript on its request.
#[test]
fn a_stop_key_counts_only_after_the_agents_last_report() {
    stop_key("t-stop", 2_000);
    assert!(stop_key_since("t-stop", 1_000));
    assert!(!stop_key_since("t-stop", 2_000), "it reported since");
    assert!(!stop_key_since("t-other", 1_000));
    stop_key("t-later", 2_000 + STOP_KEY_KEPT_MS);
    assert!(!stop_key_since("t-stop", 1_000), "old keys are let go");
}

// A Claude killed mid-turn leaves a transcript that reads as going on for good.
#[test]
fn a_turn_is_believed_only_with_its_agent_alive() {
    assert!(!goes_on(
        "p",
        "claude_code_0f8c2a51-6a8e-4c43-9a1e-2b7f3f5d9c10",
        "t-unwatched",
        None,
        0
    ));
}

#[test]
fn a_reading_holds_while_the_file_is_unchanged() {
    let path = PathBuf::from("/nowhere/s1.jsonl");
    remember(path.clone(), (10, None), Some(true));
    assert_eq!(read_before(&path, (10, None)), Some(Some(true)));
    assert_eq!(read_before(&path, (11, None)), None, "it grew");
}

#[test]
fn only_a_claude_session_key_has_a_transcript() {
    assert_eq!(transcript_says("p", "codex_p-1", None), None);
    assert_eq!(
        transcript_says("p", "claude_code_../../etc/passwd", None),
        None
    );
    assert_eq!(transcript_says("p", "deploy", None), None);
}

#[test]
fn a_queued_prompt_takes_over_from_a_stopped_turn() {
    let at = |record: &str, second: u32| {
        record.replacen(
            '{',
            &format!(r#"{{"timestamp":"2026-12-16T05:41:{second:02}.000Z","#),
            1,
        )
    };
    let stop = timestamp_millis(&serde_json::json!({"timestamp": "2026-12-16T05:41:14.000Z"}));
    let stop = stop.expect("a time");
    let interrupt = r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user]"}]}}"#;
    let (asked, stopped) = (at(PROMPT, 2), at(interrupt, 14));
    let (queued, working) = (at(PROMPT, 14), at(TOOL_USE, 21));

    let records = [asked.as_str(), &stopped, &queued, METADATA[0], &working];
    assert!(took_over(&window(&records), stop));
    assert!(
        !took_over(&window(&records), stop + 1_000),
        "an earlier stop"
    );
    assert!(
        !took_over(&window(&records[..2]), stop),
        "nothing follows yet"
    );
    assert!(
        !took_over(&window(&[&asked, &at(PROMPT, 15)]), stop),
        "read by the turn that goes on"
    );
    assert!(
        !took_over(&window(&[&asked, &stopped, &at(TOOL_RESULT, 15)]), stop),
        "a tool's result is no prompt"
    );
}

// Claude 2.1.318: a UserPromptSubmit hook that exits with 2, lpm's own beside it.
#[test]
fn a_refused_prompt_and_a_stop_cut_the_turn_short() {
    let note = |why: &str, second: u32| {
        serde_json::json!({
            "type": "system",
            "subtype": "informational",
            "timestamp": format!("2026-12-16T05:41:{second:02}.000Z"),
            "content": format!("UserPromptSubmit operation blocked by hook:\n{why}\n\n\nOriginal prompt: the key is 123"),
        })
        .to_string()
    };
    let heard = timestamp_millis(&serde_json::json!({"timestamp": "2026-12-16T05:41:14.000Z"}));
    let heard = heard.expect("a time") - REPORTED_AFTER_MS;
    let refused = note("[~/check.sh]: No secrets here", 14);
    let tail = [ANSWER, TURN_DURATION, refused.as_str(), METADATA[1]];

    let cut_short = |tail: &[&str], since| read_cut_short(tail, since, None);

    assert_eq!(verdict(&window(&tail)), Some(false));
    assert!(cut_short(&tail, heard));
    assert!(!cut_short(&tail, heard + 5_000), "an earlier prompt's");
    assert!(
        !cut_short(&[&refused, PROMPT], heard),
        "one that went through"
    );
    assert!(!cut_short(&[PROMPT, TURN_DURATION], heard));

    let stopped = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user for tool use]"}]}}"#;
    assert!(cut_short(&[PROMPT, stopped], heard));
    assert!(!cut_short(&[PROMPT, stopped], heard + 5_000));
    assert!(!cut_short(&[stopped, PROMPT], heard));

    let why = |record: &str| refusal(&serde_json::from_str(record).expect("a record"));
    assert_eq!(why(&refused).as_deref(), Some("No secrets here"));
    assert_eq!(why(&note("Two\nlines", 14)).as_deref(), Some("Two lines"));
    assert_eq!(
        why(&note("[~/check.sh]: No stderr output", 14)).as_deref(),
        Some("")
    );
    assert_eq!(why(PROMPT), None);
}

#[test]
fn a_stop_before_the_first_word_leaves_the_prompt_unanswered() {
    let prompt = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":"keep busy"}}"#;
    let sent = timestamp_millis(&serde_json::from_str(prompt).expect("a record")).expect("a time");
    let cut_short = |tail: &[&str], stop| read_cut_short(tail, sent - 1_000, stop);

    assert!(cut_short(&[ANSWER, prompt], Some(sent + 3_000)));
    assert!(cut_short(&[ANSWER, prompt, REQUEST], Some(sent + 3_000)));
    assert!(!cut_short(&[ANSWER, prompt], None));
    assert!(
        !cut_short(&[ANSWER, prompt], Some(sent - 500)),
        "the key stopped the turn before"
    );
    assert!(
        !cut_short(&[prompt, TOOL_RESULT, REQUEST], Some(sent + 3_000)),
        "a turn past its first word says so itself"
    );

    let blob = long_request();
    assert!(
        cut_short(&[prompt, &blob, REQUEST], Some(sent + 3_000)),
        "a chat's first request is long"
    );
    assert!(!cut_short(&[prompt, &blob, REQUEST], None));
}

// Claude 2.1.318: a skill, a woken session and a shell-mode line, each with the
// request that follows it.
#[test]
fn a_turn_no_prompt_began_is_stopped_before_its_first_word_too() {
    let skill = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":"<command-message>tidy</command-message>\n<command-name>/tidy</command-name>"}}"#;
    let body = r#"{"type":"user","isMeta":true,"timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":[{"type":"text","text":"Tidy the shop."}]}}"#;
    let woken = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":"<task-notification>build finished</task-notification>"}}"#;
    let shell = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":"<bash-stdout>hi</bash-stdout><bash-stderr></bash-stderr>"}}"#;
    let began = timestamp_millis(&serde_json::from_str(skill).expect("a record")).expect("a time");
    let blob = long_request();
    let turns: [&[&str]; 4] = [
        &[skill, body, METADATA[3]],
        &[skill],
        &[woken],
        &[shell, REQUEST],
    ];

    for turn in turns {
        for before in [&[][..], &[PROMPT, ANSWER, STOP_SUMMARY, TURN_DURATION]] {
            for after in [&[REQUEST][..], &[blob.as_str(), REQUEST, METADATA[0]], &[]] {
                let tail = [before, turn, after].concat();
                let cut_short = |stop| read_cut_short(&tail, began - 1_000, stop);
                assert!(cut_short(Some(began + 3_000)), "{turn:?} after {before:?}");
                assert!(!cut_short(None), "{turn:?} not stopped");
                assert!(!cut_short(Some(began - 500)), "{turn:?} began since");
                let answered = [&tail[..], &[THINKING]].concat();
                assert!(
                    !read_cut_short(&answered, began - 1_000, Some(began + 3_000)),
                    "{turn:?} past its first word"
                );
            }
        }
    }
}

#[test]
fn a_stop_of_the_prompt_before_is_not_the_skills() {
    let prompt = r#"{"type":"user","timestamp":"2026-12-16T05:41:10.000Z","message":{"role":"user","content":"keep busy"}}"#;
    let skill = r#"{"type":"user","timestamp":"2026-12-16T05:41:14.000Z","message":{"role":"user","content":"<command-message>tidy</command-message>"}}"#;
    let began = timestamp_millis(&serde_json::from_str(skill).expect("a record")).expect("a time");
    let tail = [ANSWER, prompt, REQUEST, skill, REQUEST];
    let cut_short = |stop| read_cut_short(&tail, began - 2_000, Some(stop));
    assert!(!cut_short(began - 1_000));
    assert!(cut_short(began + 1_000));
}

// What Claude writes in the middle of a turn began none, and a command of its own
// starts none.
#[test]
fn a_note_in_a_turn_or_after_one_is_not_a_turn_stopped() {
    let at = "2026-12-16T05:41:14.000Z";
    let user = |text: &str| {
        serde_json::json!({"type": "user", "timestamp": at, "message": {"role": "user", "content": text}})
            .to_string()
    };
    let note = serde_json::json!({"type": "user", "timestamp": at, "isMeta": true, "message": {"role": "user", "content": "[Image: 3000x2000]"}})
        .to_string();
    let model = user("<command-name>/model</command-name>");
    let printed = user("<local-command-stdout>Set model</local-command-stdout>");
    let woken = user("<task-notification>build finished</task-notification>");
    let written = timestamp_millis(&serde_json::json!({"timestamp": at})).expect("a time");
    let cut_short = |tail: &[&str]| read_cut_short(tail, written - 1_000, Some(written + 3_000));

    for mid_turn in [&note, &model, &woken] {
        assert!(
            !cut_short(&[PROMPT, TOOL_USE, TOOL_RESULT, mid_turn, REQUEST]),
            "{mid_turn}"
        );
    }
    assert!(!cut_short(&[PROMPT, TOOL_USE, &woken]));
    assert!(!cut_short(&[ANSWER, TURN_DURATION, &model, &printed]));
    assert!(!cut_short(&[&note, &model, &printed]));
}

fn long_request() -> String {
    format!(
        r#"{{"type":"api-request-shape","content":"{}"}}"#,
        "x".repeat(3 * TAIL_BYTES as usize)
    )
}

fn read_cut_short(tail: &[&str], since: i64, stop: Option<i64>) -> bool {
    let dir = tempfile::tempdir().expect("a folder");
    let transcript = dir.path().join("chat.jsonl");
    std::fs::write(&transcript, window(tail)).expect("a transcript");
    cut_short_in(&transcript, since, stop)
}
