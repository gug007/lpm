//! A diff's hunks as separate changes, and a file put together with only some of
//! them. Both read bytes: a file can be in any encoding.
use std::collections::HashSet;
use std::ops::Range;

/// The lines one change replaces and the ones it puts there, counted from 0.
#[derive(Debug, PartialEq)]
pub(super) struct Change {
    pub(super) old: Range<usize>,
    pub(super) new: Range<usize>,
}

/// The changes in a diff's hunks, in order.
pub(super) fn changes(diff: &[u8]) -> Vec<Change> {
    let mut found: Vec<Change> = Vec::new();
    let (mut old, mut new) = (0, 0);
    let (mut old_left, mut new_left) = (0, 0);
    let mut open = false;
    for line in diff.split_inclusive(|b| *b == b'\n') {
        if old_left == 0 && new_left == 0 {
            if let Some([a, b]) = hunk_ranges(line) {
                (old, old_left) = (a.start, a.len());
                (new, new_left) = (b.start, b.len());
                open = false;
            }
            continue;
        }
        let (gone, came) = match line.first() {
            Some(b'\\') => continue,
            Some(b'-') => (1, 0),
            Some(b'+') => (0, 1),
            _ => {
                (old, new) = (old + 1, new + 1);
                old_left = old_left.saturating_sub(1);
                new_left = new_left.saturating_sub(1);
                open = false;
                continue;
            }
        };
        if !open {
            found.push(Change {
                old: old..old,
                new: new..new,
            });
            open = true;
        }
        (old, new) = (old + gone, new + came);
        old_left = old_left.saturating_sub(gone);
        new_left = new_left.saturating_sub(came);
        if let Some(change) = found.last_mut() {
            change.old.end = old;
            change.new.end = new;
        }
    }
    found
}

/// `@@ -12,6 +14,8 @@` as the lines it covers on each side. What follows is a
/// line of the file, in whatever encoding it has.
fn hunk_ranges(line: &[u8]) -> Option<[Range<usize>; 2]> {
    let mut words = line.strip_prefix(b"@@ ")?.split(|b| *b == b' ');
    let mut side = |sign: char| {
        let word = std::str::from_utf8(words.next()?)
            .ok()?
            .strip_prefix(sign)?;
        let (at, count) = word.split_once(',').unwrap_or((word, "1"));
        let (at, count): (usize, usize) = (at.parse().ok()?, count.parse().ok()?);
        // With no lines of its own, a side names the line the change comes after.
        let start = if count == 0 { at } else { at.checked_sub(1)? };
        Some(start..start + count)
    };
    Some([side('-')?, side('+')?])
}

/// `old` with the `picked` changes made, in bytes.
pub(super) fn apply(
    old: &[u8],
    new: &[u8],
    changes: &[Change],
    picked: &HashSet<usize>,
) -> Option<Vec<u8>> {
    let old: Vec<&[u8]> = old.split_inclusive(|b| *b == b'\n').collect();
    let new: Vec<&[u8]> = new.split_inclusive(|b| *b == b'\n').collect();
    let mut out = Vec::new();
    let mut at = 0;
    for (i, change) in changes.iter().enumerate() {
        out.extend(old.get(at..change.old.start)?.concat());
        out.extend(if picked.contains(&i) {
            new.get(change.new.clone())?.concat()
        } else {
            old.get(change.old.clone())?.concat()
        });
        at = change.old.end;
    }
    out.extend(old.get(at..)?.concat());
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hunk_ranges_count_from_nothing() {
        assert_eq!(
            hunk_ranges(b"@@ -12,6 +14,8 @@ fn a() {\n"),
            Some([11..17, 13..21])
        );
        assert_eq!(hunk_ranges(b"@@ -1 +1 @@\n"), Some([0..1, 0..1]));
        assert_eq!(hunk_ranges(b"@@ -0,0 +1,3 @@\n"), Some([0..0, 0..3]));
        assert_eq!(hunk_ranges(b"+@@ -1 +1 @@\n"), None);
    }
}
