use crate::agent_dialog::read_screen;
use crate::termgrid::Grid;
use crate::termvt::Parser;

// Claude Code 2.1.353 in a wide terminal, asking next to the files it changed.
const ASK: [&str; 14] = [
    "❯ Audit the 結帳",
    "",
    "────────────────────────────────────────────────────────────",
    "  Ask · Audit",
    "",
    "  Which parts should I fix?",
    "    1. [✔] Payment",
    "           It loses orders",
    "    2. [ ] Cart",
    "           Slow on phones",
    "  ❯ 3. [ ] Type something else",
    "       Submit",
    "",
    "  ↑/↓ to navigate · space to toggle · esc to cancel",
];

fn beside_a_panel(rows: &[&str], edge: usize) -> String {
    let drawn = rows.iter().enumerate().map(|(y, row)| {
        let file = if y % 2 == 0 { "│src/prices.js" } else { "│" };
        format!("\x1b[{};1H{row}\x1b[{};{}H{file}", y + 1, y + 1, edge + 1)
    });
    drawn.collect()
}

#[test]
fn a_question_beside_the_changed_files_reads_as_it_does_alone() {
    let alone: String = ASK.join("\r\n");
    let alone = read_screen(&alone, 60, 14).unwrap();
    let wide = read_screen(&beside_a_panel(&ASK, 60), 110, 14).unwrap();
    assert_eq!(wide.question, "Which parts should I fix?");
    assert_eq!(wide.submit.as_ref().unwrap().label, "Submit");
    assert_eq!(wide.options[1].label, "Cart");
    assert_eq!(wide, alone);
}

#[test]
fn a_line_that_stops_short_of_the_bottom_is_the_agents_own() {
    let mut grid = Grid::new(110, 14);
    let drawn = beside_a_panel(&ASK[..13], 60);
    Parser::default().feed(drawn.as_bytes(), &mut grid);
    assert_eq!(grid.own_cols(), 110);
    assert!(grid.drawn_rows()[0].ends_with("│src/prices.js"));
}
