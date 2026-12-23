//! Pull requests built on one another: one that merges into the branch of
//! another open one rests on it, and is reviewed and merged after it.
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// What says where a pull request stands among the other open ones.
pub struct Link<'a> {
    pub number: u64,
    pub branch: &'a str,
    pub base: &'a str,
    pub from_fork: bool,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct StackPlace {
    /// 1 for the one to merge first.
    pub place: usize,
    /// How many there are from that one to the last built on this.
    pub of: usize,
    /// The pull request it's built on; none for the first.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub on: Option<u64>,
    /// The branch it merges into.
    pub base: String,
}

/// The place of each of `pulls` that is built on another, or has one built on it.
pub fn places(pulls: &[Link]) -> HashMap<u64, StackPlace> {
    let on = parents(pulls);
    let above = |number: u64| std::iter::successors(on.get(&number), |n| on.get(n)).copied();
    let mut later: HashMap<u64, usize> = HashMap::new();
    for pull in pulls {
        for (i, number) in above(pull.number).enumerate() {
            let most = later.entry(number).or_default();
            *most = (*most).max(i + 1);
        }
    }
    pulls
        .iter()
        .filter_map(|pull| {
            let place = above(pull.number).count() + 1;
            let of = place + later.get(&pull.number).copied().unwrap_or(0);
            (of > 1).then(|| {
                let stands = StackPlace {
                    place,
                    of,
                    on: on.get(&pull.number).copied(),
                    base: pull.base.to_string(),
                };
                (pull.number, stands)
            })
        })
        .collect()
}

/// The pull request each one is built on. A fork's branch is never another's
/// base, whatever its name, and of two on one branch the older counts.
fn parents(pulls: &[Link]) -> HashMap<u64, u64> {
    let mut heads: HashMap<&str, Vec<u64>> = HashMap::new();
    for pull in pulls {
        if !pull.from_fork && !pull.branch.is_empty() {
            heads.entry(pull.branch).or_default().push(pull.number);
        }
    }
    let mut on: HashMap<u64, u64> = pulls
        .iter()
        .filter_map(|pull| {
            let bases = heads.get(pull.base)?;
            let oldest = bases.iter().filter(|n| **n != pull.number).min()?;
            Some((pull.number, *oldest))
        })
        .collect();
    // Two that merge into each other go round in a circle: its oldest comes first.
    let mut numbers: Vec<u64> = pulls.iter().map(|p| p.number).collect();
    numbers.sort_unstable();
    for number in numbers {
        let mut seen = HashSet::new();
        let mut at = number;
        while let Some(&next) = on.get(&at) {
            if next == number {
                on.remove(&number);
                break;
            }
            if !seen.insert(next) {
                break;
            }
            at = next;
        }
    }
    on
}

#[cfg(test)]
#[path = "pull_stacks_tests.rs"]
mod tests;
