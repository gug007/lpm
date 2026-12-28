use crate::termgrid::Grid;
use crate::termvt::Parser;

fn drawn(cols: usize, rows: usize, output: &str) -> Vec<String> {
    let mut grid = Grid::new(cols, rows);
    Parser::default().feed(output.as_bytes(), &mut grid);
    let trimmed = |row: String| row.trim_end().to_string();
    grid.screen_rows().into_iter().map(trimmed).collect()
}

fn row(output: &str) -> String {
    drawn(20, 1, output).remove(0)
}

#[test]
fn a_word_put_after_marked_or_wide_letters_lands_beside_them() {
    assert_eq!(row("ठीक\x1b[5Gकरें\x1b[8G?"), "ठीक करें ?");
    assert_eq!(row("ที่สุด\x1b[5Gok"), "ที่สุด ok");
    assert_eq!(row("❌\x1b[4GNo,\x1b[8Gwait\r❌ No, wait"), "❌ No, wait");
}

/// Claude writes an emoji it takes for one, then puts the next word where that one
/// ends: over what the terminal drew of its second part.
#[test]
fn half_of_a_wide_glyph_drawn_over_takes_the_other_half_along() {
    assert_eq!(row("👍🏽\x1b[3G Ask"), "👍 Ask");
    assert_eq!(row("👍🏽\x1b[4GAsk"), "👍 Ask");
    assert_eq!(row("a🚀b\x1b[3G-"), "a -b");
    assert_eq!(row("a🚀b\x1b[2G-"), "a- b");
    assert_eq!(row("a🚀b\x1b[2G한"), "a한b");
}

#[test]
fn erasing_half_of_a_wide_glyph_erases_it_whole() {
    assert_eq!(row("a🚀b\x1b[3G\x1b[K"), "a");
    assert_eq!(row("a🚀b\x1b[2G\x1b[1K"), "   b");
    assert_eq!(row("a🚀b\x1b[2G\x1b[X"), "a  b");
}

#[test]
fn erasing_the_rest_of_a_full_row_keeps_its_last_letter() {
    assert_eq!(drawn(4, 1, "abcd\x1b[K"), ["abcd"]);
    assert_eq!(drawn(4, 1, "abcd\x1b[1K"), [""]);
    assert_eq!(drawn(4, 1, "ab🚀\x1b[K\x1b[J"), ["ab🚀"]);
}

#[test]
fn cells_moved_along_keep_their_marks() {
    assert_eq!(row("कु b\u{301}c\x1b[2G\x1b[2@"), "कु   b\u{301}c");
    assert_eq!(row("xyकु b\u{301}\x1b[1G\x1b[2P"), "कु b\u{301}");
    assert_eq!(row("a🚀b\x1b[3G\x1b[P"), "a b");
    assert_eq!(drawn(4, 1, "ab🚀\x1b[1G\x1b[@"), [" ab"]);
}

#[test]
fn a_wide_glyph_that_does_not_fit_leaves_the_edge_blank() {
    assert_eq!(drawn(4, 2, "abcd\r\x1b[3C🚀"), ["abc", "🚀"]);
}

#[test]
fn a_mark_goes_on_the_letter_it_follows_and_nowhere_else() {
    assert_eq!(row("e\x1b[1m\u{301}"), "e\u{301}");
    assert_eq!(row("🚀\u{fe0f}a"), "🚀\u{fe0f}a");
    assert_eq!(drawn(2, 2, "ab\u{301}c"), ["ab\u{301}", "c"]);
    assert_eq!(drawn(4, 2, "ab\r\n\u{301}c"), ["ab", "c"]);
}

#[test]
fn marks_come_back_in_the_order_they_arrived() {
    let shin = "ש\u{5bc}\u{5c1}";
    assert_eq!(
        row(&format!("{shin}e\u{301}\r{shin}")),
        format!("{shin}e\u{301}")
    );
}

#[test]
fn a_soft_hyphen_and_a_control_draw_nothing() {
    assert_eq!(row("soft\u{ad}ware\u{85}s"), "softwares");
}
