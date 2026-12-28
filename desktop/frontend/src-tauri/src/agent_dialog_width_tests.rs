// The questions of src/terminalWidth.test.ts, as Claude Code's output was: letters
// the Mac's own terminal draws wider or narrower than Claude counts them land on
// other ones.
use super::*;
use serde::Deserialize;

#[derive(Deserialize)]
struct Capture {
    name: String,
    cols: u16,
    rows: u16,
    steps: Vec<Step>,
    top: usize,
    screen: Vec<String>,
}

#[derive(Deserialize)]
struct Step {
    drawn: String,
    /// Left out where only the highlight moved.
    dialog: Option<Asked>,
}

#[derive(Deserialize)]
struct Asked {
    question: String,
    answers: Option<Vec<(String, String)>>,
    tabs: Option<Vec<String>>,
    tab: Option<usize>,
}

fn captures() -> Vec<Capture> {
    serde_json::from_str(include_str!("../../src/terminalWidth.captures.json")).unwrap()
}

#[test]
fn a_question_in_any_script_and_with_emoji_reads_as_claude_wrote_it() {
    for capture in captures() {
        let name = &capture.name;
        let mut grid = dialog_grid(capture.cols, capture.rows);
        let mut parser = Parser::default();
        let mut asked = None;
        let mut id = String::new();
        for step in &capture.steps {
            parser.feed(step.drawn.as_bytes(), &mut grid);
            let dialog = read_grid(&grid).unwrap_or_else(|| panic!("{name}: no question"));
            if step.dialog.is_none() {
                assert_eq!(id, fingerprint(&dialog), "{name}");
            }
            id = fingerprint(&dialog);
            asked = step.dialog.as_ref().or(asked);
            let asked = asked.unwrap();
            assert_eq!(dialog.question, asked.question, "{name}");
            if let Some(answers) = &asked.answers {
                let read = dialog.options.iter().take(answers.len());
                let read = read.map(|o| (o.label.clone(), o.description.clone()));
                assert_eq!(&read.collect::<Vec<_>>(), answers, "{name}");
            }
            let tabs = dialog.tabs.as_deref();
            let labels: Option<Vec<String>> =
                tabs.map(|tabs| tabs.iter().map(|tab| tab.label.clone()).collect());
            assert_eq!(labels, asked.tabs, "{name}");
            let current = tabs.and_then(|tabs| tabs.iter().position(|tab| tab.current));
            assert_eq!(current, asked.tab, "{name}");
        }
        let rows = grid.drawn_rows();
        let rows: Vec<&str> = rows.iter().map(|row| row.trim_end()).collect();
        let end = capture.top + capture.screen.len();
        assert_eq!(rows[capture.top..end], capture.screen, "{name}");
    }
}
