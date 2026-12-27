// The part of someone's own config a phone can put into the repo's .lpm.yml: its
// services, actions and profiles, without the values of their variables. The
// desktop's editor does the same in src/sharedSetup.ts, where comments survive.
use crate::envref;
use serde_json::{json, Value as Json};
use serde_norway::{Mapping, Value as Yaml};

const SHARED: [&str; 4] = ["services", "actions", "terminals", "profiles"];

/// `{ yaml, leftOut: [{ owner, names }] }`, or null when there is nothing to share
/// or the config can't be read.
pub(crate) fn shared_setup(own: &str) -> Json {
    let Ok(mut doc) = serde_norway::from_str::<Yaml>(own) else {
        return Json::Null;
    };
    if doc.apply_merge().is_err() {
        return Json::Null;
    }
    let Yaml::Mapping(mut top) = doc else {
        return Json::Null;
    };
    top.retain(|key, value| SHARED.contains(&name_of(key).as_str()) && filled(value));
    if top.is_empty() {
        return Json::Null;
    }
    let mut left_out = Vec::new();
    for (key, value) in top.iter_mut() {
        if let (true, Yaml::Mapping(entries)) = (name_of(key) != "profiles", value) {
            drop_each(entries, "", &mut left_out);
        }
    }
    match serde_norway::to_string(&top) {
        Ok(yaml) => json!({ "yaml": yaml, "leftOut": left_out }),
        Err(_) => Json::Null,
    }
}

fn filled(value: &Yaml) -> bool {
    value.as_mapping().is_some_and(|map| !map.is_empty())
}

fn name_of(key: &Yaml) -> String {
    match key {
        Yaml::String(s) => s.clone(),
        other => serde_norway::to_string(other)
            .unwrap_or_default()
            .trim()
            .to_string(),
    }
}

fn drop_each(entries: &mut Mapping, under: &str, left_out: &mut Vec<Json>) {
    for (key, value) in entries.iter_mut() {
        drop_values(value, &format!("{under}{}", name_of(key)), left_out);
    }
    entries.retain(|_, value| !value.is_mapping() || filled(value));
}

// A value that only says where a secret is kept can go into the repo.
fn is_plain(value: &Yaml) -> bool {
    value.as_str().and_then(envref::parse).is_none()
}

fn drop_values(entry: &mut Yaml, owner: &str, left_out: &mut Vec<Json>) {
    let Yaml::Mapping(entry) = entry else { return };
    if let Some(Yaml::Mapping(env)) = entry.get_mut("env") {
        let names: Vec<String> = env
            .iter()
            .filter(|(_, value)| is_plain(value))
            .map(|(key, _)| name_of(key))
            .collect();
        env.retain(|_, value| !is_plain(value));
        if !names.is_empty() {
            left_out.push(json!({ "owner": owner, "names": names }));
        }
    }
    if entry.get("env").is_some_and(|env| !filled(env)) {
        entry.remove("env");
    }
    if let Some(Yaml::Mapping(options)) = entry.get_mut("actions") {
        drop_each(options, &format!("{owner} › "), left_out);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_what_a_team_shares_and_names_the_values_left_out() {
        let setup = shared_setup(
            "name: shop\nroot: ~/shop\nservices:\n  web:\n    cmd: npm run dev\n    port: 3000\n    \
             env:\n      API_KEY: abc123\n      DB: op://dev/db/url\n  worker: npm run worker\n\
             actions:\n  deploy:\n    actions:\n      staging:\n        cmd: ./deploy\n        \
             env:\n          TOKEN: t0ps3cret\nprofiles:\n  full: [web, worker]\n",
        );
        let yaml = setup["yaml"].as_str().unwrap();
        for kept in [
            "npm run dev",
            "op://dev/db/url",
            "npm run worker",
            "./deploy",
            "full:",
        ] {
            assert!(yaml.contains(kept), "{kept} in {yaml}");
        }
        for gone in ["abc123", "t0ps3cret", "~/shop", "name: shop"] {
            assert!(!yaml.contains(gone), "{gone} in {yaml}");
        }
        assert_eq!(
            setup["leftOut"],
            json!([
                { "owner": "web", "names": ["API_KEY"] },
                { "owner": "deploy › staging", "names": ["TOKEN"] },
            ])
        );
    }

    #[test]
    fn values_behind_an_anchor_stay_out_too() {
        let setup = shared_setup(
            "base: &base\n  env:\n    KEY: hidden\nservices:\n  web:\n    <<: *base\n    cmd: run\n",
        );
        assert!(!setup.to_string().contains("hidden"));
        assert_eq!(
            setup["leftOut"],
            json!([{ "owner": "web", "names": ["KEY"] }])
        );
    }

    #[test]
    fn nothing_to_share_is_null() {
        for own in [
            "",
            "name: shop\nroot: ~/shop\n",
            "services: {}\n",
            "services: [\n",
        ] {
            assert!(shared_setup(own).is_null(), "{own:?}");
        }
    }
}
