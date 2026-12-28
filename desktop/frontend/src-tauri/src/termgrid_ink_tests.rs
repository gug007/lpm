use super::*;
use crate::termvt::Parser;

const GREY: &str = "\x1b[38;2;153;153;153m";

fn grid(output: &str) -> Grid {
    let mut grid = Grid::new(20, 4);
    grid.track_ink();
    Parser::default().feed(output.as_bytes(), &mut grid);
    grid
}

#[test]
fn a_row_says_what_its_characters_are_drawn_in() {
    let grid = grid(&format!("{GREY}1.\x1b[39m 赤い{GREY} deep\x1b[0m"));
    let drawn = grid.drawn_rows();
    let inks = grid.inks(&drawn);
    let ink = |at| inks("1. 赤い deep", at);
    assert_eq!(ink(Some(0)), Some(RGB | 0x99_9999));
    assert_eq!(ink(Some(3)), Some(0));
    assert_eq!(ink(Some(4)), Some(0));
    assert_eq!(ink(Some(6)), ink(Some(0)));
    assert_eq!(ink(None), ink(Some(0)));
}

#[test]
fn the_palettes_colors_and_faint_ones_are_told_apart() {
    let mut grid = Grid::new(20, 4);
    grid.track_ink();
    grid.track_faint();
    let output = "\x1b[31ma\x1b[91mb\x1b[38;5;1mc\x1b[39md\x1b[2me";
    Parser::default().feed(output.as_bytes(), &mut grid);
    let drawn = grid.drawn_rows();
    let inks = grid.inks(&drawn);
    let drawn: Vec<u32> = (0..5).filter_map(|at| inks("abcde", Some(at))).collect();
    assert_eq!(drawn, [PALETTE | 1, PALETTE | 9, PALETTE | 1, 0, FAINT]);
}

#[test]
fn a_row_drawn_twice_says_only_what_both_do() {
    let grid = grid(&format!("❯ {GREY}Yes\x1b[0m!\r\n  Yes!"));
    let drawn = grid.drawn_rows();
    let inks = grid.inks(&drawn);
    assert_eq!(inks("  Yes!", Some(2)), None);
    assert_eq!(inks("  Yes!", None), Some(0));
}
