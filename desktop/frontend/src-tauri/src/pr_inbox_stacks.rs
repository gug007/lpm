//! The pull requests waiting on your review, in the order they build on each other.
use crate::pr_inbox::WaitingPr;
use crate::pull_request::gh_out;
use crate::pull_stacks::{places, Link};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};

const LINK_FIELDS: &str = "number,headRefName,baseRefName,isCrossRepository";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhLink {
    number: u64,
    head_ref_name: String,
    base_ref_name: String,
    is_cross_repository: bool,
}

/// `waiting` as a stack reads. One may be built on another that doesn't wait on
/// you, so every open one is asked for; without an answer the list stays as it is.
pub fn in_stacks(cwd: &str, waiting: Vec<WaitingPr>) -> Vec<WaitingPr> {
    let open = gh_out(
        cwd,
        &[
            "pr",
            "list",
            "--state",
            "open",
            "--limit",
            "100",
            "--json",
            LINK_FIELDS,
        ],
    );
    match open {
        Ok(open) => stacked(waiting, &open),
        Err(_) => waiting,
    }
}

/// `waiting` with each one's place among the `open` ones, those built on another
/// in the list right after it.
fn stacked(mut waiting: Vec<WaitingPr>, open: &str) -> Vec<WaitingPr> {
    let open: Vec<GhLink> = serde_json::from_str(open).unwrap_or_default();
    let links: Vec<Link> = open
        .iter()
        .map(|p| Link {
            number: p.number,
            branch: &p.head_ref_name,
            base: &p.base_ref_name,
            from_fork: p.is_cross_repository,
        })
        .collect();
    let mut stacks = places(&links);
    let on: HashMap<u64, u64> = stacks
        .iter()
        .filter_map(|(number, stack)| Some((*number, stack.on?)))
        .collect();
    for pr in &mut waiting {
        pr.stack = stacks.remove(&pr.number);
    }
    // The way down to each from the first one of its stack that is in the list.
    let listed: HashSet<u64> = waiting.iter().map(|p| p.number).collect();
    let path = |number: u64| -> Vec<u64> {
        let mut path: Vec<u64> = std::iter::successors(Some(number), |n| on.get(n).copied())
            .filter(|n| listed.contains(n))
            .collect();
        path.reverse();
        path
    };
    let newest: HashMap<u64, usize> = waiting
        .iter()
        .enumerate()
        .rev()
        .flat_map(|(i, pr)| path(pr.number).into_iter().map(move |n| (n, i)))
        .collect();
    waiting.sort_by_cached_key(|pr| -> Vec<(usize, u64)> {
        path(pr.number)
            .into_iter()
            .map(|n| (newest[&n], n))
            .collect()
    });
    waiting
}

#[cfg(test)]
#[path = "pr_inbox_stacks_tests.rs"]
mod tests;
