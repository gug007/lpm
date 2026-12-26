//! Which lock file brings a Python environment back as it is. An environment with
//! a package its lock file doesn't name isn't brought back by any.
use super::How;
use crate::startcheck::packages::packages_in;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use toml_edit::{DocumentMut, Item, Table, Value};

/// What a new environment has by itself.
const OWN: &[&str] = &["pip", "setuptools", "wheel"];

pub(super) fn how(venv: &Path, project: &Path) -> Option<How> {
    if !venv.join("pyvenv.cfg").is_file() {
        return None;
    }
    let installed = installed(venv)?;
    let is_all = |known: &HashSet<String>| installed.iter().all(|name| known.contains(name));
    let toml = |file: &str| read(&project.join(file));
    if let Some(lock) = toml("uv.lock") {
        let lock = UvLock::of(&lock)?;
        return if is_all(&lock.usual()) {
            Some(How::Uv)
        } else {
            is_all(&lock.names()).then_some(How::UvAll)
        };
    }
    if let Ok(lock) = std::fs::read(project.join("Pipfile.lock")) {
        return is_all(&pipenv_names(&lock)?).then_some(How::Pipenv);
    }
    let (lock, [usual, all]) = match toml("poetry.lock") {
        Some(lock) => (lock, [How::Poetry, How::PoetryAll]),
        None => (toml("pdm.lock")?, [How::Pdm, How::PdmAll]),
    };
    let own = toml("pyproject.toml")?;
    let mut known: HashSet<String> = tables(&lock).filter_map(name_of).collect();
    known.extend(project_name(&own));
    let optional = Optional::of(&own);
    let is_back = is_all(&known) && !optional.groups;
    is_back.then_some(if optional.extras { all } else { usual })
}

fn read(file: &Path) -> Option<DocumentMut> {
    std::fs::read_to_string(file).ok()?.parse().ok()
}

/// As packages are compared: `Foo_Bar` is `foo-bar`.
fn normal(name: &str) -> String {
    let parts = name.split(['-', '_', '.']).filter(|part| !part.is_empty());
    parts.collect::<Vec<_>>().join("-").to_lowercase()
}

/// The packages in `venv`; None when that can't be told.
fn installed(venv: &Path) -> Option<Vec<String>> {
    let mut found = Vec::new();
    for entry in std::fs::read_dir(packages_in(venv)?).ok()?.flatten() {
        let name = entry.file_name().into_string().ok()?;
        let Some(package) = name.strip_suffix(".dist-info") else {
            // One made by a Python too old to say what it is.
            if name.ends_with(".egg-info") || name.ends_with(".egg-link") {
                return None;
            }
            continue;
        };
        found.push(normal(package.rsplit_once('-')?.0));
    }
    found.retain(|name| !OWN.contains(&name.as_str()));
    Some(found)
}

fn tables(lock: &DocumentMut) -> impl Iterator<Item = &Table> {
    let all = lock.get("package").and_then(Item::as_array_of_tables);
    all.into_iter().flatten()
}

fn name_of(package: &Table) -> Option<String> {
    Some(normal(package.get("name")?.as_str()?))
}

fn pipenv_names(lock: &[u8]) -> Option<HashSet<String>> {
    let lock: serde_json::Value = serde_json::from_slice(lock).ok()?;
    let sections = ["default", "develop"].map(|section| lock[section].as_object());
    let packages = sections.into_iter().flatten().flatten();
    Some(packages.map(|(name, _)| normal(name)).collect())
}

fn project_name(own: &DocumentMut) -> Option<String> {
    let of = |table: Option<&Item>| Some(normal(table?.get("name")?.as_str()?));
    of(own.get("project")).or_else(|| of(own.get("tool")?.get("poetry")))
}

/// What a plain install leaves out.
struct Optional {
    extras: bool,
    /// Poetry's groups that are only installed when they're named.
    groups: bool,
}

impl Optional {
    fn of(own: &DocumentMut) -> Self {
        let has = |path: &[&str]| {
            let start = Some(own.as_item());
            let found = path.iter().fold(start, |at, key| at?.get(key));
            found
                .and_then(Item::as_table_like)
                .is_some_and(|table| !table.is_empty())
        };
        let groups = own
            .get("tool")
            .and_then(|tool| tool.get("poetry")?.get("group")?.as_table_like())
            .is_some_and(|groups| {
                let is_optional = |(_, group): (&str, &Item)| {
                    group.get("optional").and_then(Item::as_bool) == Some(true)
                };
                groups.iter().any(is_optional)
            });
        Optional {
            extras: has(&["project", "optional-dependencies"])
                || has(&["tool", "poetry", "extras"]),
            groups,
        }
    }
}

type Needs = Vec<(String, Vec<String>)>;

#[derive(Default)]
struct Package {
    needs: Needs,
    extras: HashMap<String, Needs>,
}

/// uv's lock file: what each package needs, and what the project itself does.
struct UvLock {
    all: HashMap<String, Package>,
    /// Without its extras, and of its groups only `dev`: what `uv sync` installs.
    own: Needs,
}

impl UvLock {
    fn of(lock: &DocumentMut) -> Option<Self> {
        let mut all: HashMap<String, Package> = HashMap::new();
        let mut own = None;
        for table in tables(lock) {
            let name = name_of(table)?;
            let of_kind = |kind: &str| -> HashMap<String, Needs> {
                let groups = table.get(kind).and_then(Item::as_table_like);
                let read = |(name, needs): (&str, &Item)| (name.to_string(), read_needs(needs));
                groups
                    .into_iter()
                    .flat_map(|g| g.iter().map(read))
                    .collect()
            };
            let needs = table
                .get("dependencies")
                .map(read_needs)
                .unwrap_or_default();
            let is_project = ["editable", "virtual"].iter().any(|kind| {
                let source = table.get("source").and_then(|source| source.get(kind));
                source.and_then(Item::as_str) == Some(".")
            });
            if is_project {
                let dev = of_kind("dev-dependencies")
                    .remove("dev")
                    .unwrap_or_default();
                own = Some([vec![(name.clone(), Vec::new())], dev].concat());
            }
            // One package can be there in several versions.
            let package = all.entry(name).or_default();
            package.needs.extend(needs);
            for (extra, needs) in of_kind("optional-dependencies") {
                package.extras.entry(extra).or_default().extend(needs);
            }
        }
        Some(UvLock { all, own: own? })
    }

    fn names(&self) -> HashSet<String> {
        self.all.keys().cloned().collect()
    }

    /// What `uv sync` installs.
    fn usual(&self) -> HashSet<String> {
        let mut seen: HashSet<(String, Option<String>)> = HashSet::new();
        let mut left = self.own.clone();
        while let Some((name, extras)) = left.pop() {
            let Some(package) = self.all.get(&name) else {
                continue;
            };
            if seen.insert((name.clone(), None)) {
                left.extend(package.needs.iter().cloned());
            }
            for extra in extras {
                if seen.insert((name.clone(), Some(extra.clone()))) {
                    left.extend(package.extras.get(&extra).into_iter().flatten().cloned());
                }
            }
        }
        seen.into_iter().map(|(name, _)| name).collect()
    }
}

fn read_needs(needs: &Item) -> Needs {
    let all = needs.as_array().into_iter().flatten();
    all.filter_map(|need| {
        let need = need.as_inline_table()?;
        let extras = need.get("extra").and_then(Value::as_array);
        let extras = extras.into_iter().flatten().filter_map(Value::as_str);
        let name = normal(need.get("name")?.as_str()?);
        Some((name, extras.map(str::to_string).collect()))
    })
    .collect()
}
