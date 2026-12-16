// `projectOrder`, the flat project list lpm reads its order from, as a sidebar
// layout leaves it. Mirrors sidebarLayout.ts flattenForProjectOrder.
use serde_json::Value;

/// The layout's projects top to bottom: each "group:<id>" token as its members,
/// each "peer:<slug>" slot skipped (a paired Mac's section holds no local
/// projects). The copies listed under their parent have no slot in a layout;
/// where `previous` lists them is the only record of the order they were put
/// in, so they follow in that order, and the project list regroups them.
pub(crate) fn of_layout(order: &[Value], groups: &[Value], previous: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for token in order.iter().filter_map(Value::as_str) {
        if token.starts_with("peer:") {
            continue;
        }
        let Some(id) = token.strip_prefix("group:") else {
            out.push(token.to_string());
            continue;
        };
        let members = groups
            .iter()
            .find(|g| g.get("id").and_then(Value::as_str) == Some(id))
            .and_then(|g| g.get("members")?.as_array());
        out.extend(
            members
                .into_iter()
                .flatten()
                .filter_map(|m| m.as_str().map(String::from)),
        );
    }
    for name in previous {
        if !out.contains(name) {
            out.push(name.clone());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn names(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_folder_stands_as_its_members_and_a_paired_mac_as_nothing() {
        let order = [json!("group:a"), json!("peer:1234abcd"), json!("web")];
        let groups = [json!({ "id": "a", "members": ["api", "cli"] })];
        assert_eq!(
            of_layout(&order, &groups, &[]),
            names(&["api", "cli", "web"])
        );
    }

    #[test]
    fn copies_keep_the_order_they_were_put_in() {
        let previous = names(&["api", "api-9", "api-1", "web"]);
        let order = [json!("web"), json!("api")];
        assert_eq!(
            of_layout(&order, &[], &previous),
            names(&["web", "api", "api-9", "api-1"])
        );
    }

    #[test]
    fn a_copy_filed_into_a_folder_is_listed_once() {
        let previous = names(&["api", "api-9", "api-1"]);
        let order = [json!("api"), json!("group:a")];
        let groups = [json!({ "id": "a", "members": ["api-1"] })];
        assert_eq!(
            of_layout(&order, &groups, &previous),
            names(&["api", "api-1", "api-9"])
        );
    }
}
