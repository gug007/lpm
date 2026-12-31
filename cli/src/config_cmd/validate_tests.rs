use super::*;

struct Shop {
    dir: tempfile::TempDir,
    ctx: Ctx,
}

impl Shop {
    fn new(own: &str) -> Self {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().join("lpm"),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::create_dir_all(ctx.templates_dir()).unwrap();
        std::fs::create_dir_all(dir.path().join("repo")).unwrap();
        let shop = Shop { dir, ctx };
        let root = shop.dir.path().join("repo");
        let own = format!("root: {}\n{own}", root.to_string_lossy());
        std::fs::write(shop.ctx.project_path("shop"), own).unwrap();
        shop
    }

    fn repo(self, text: &str) -> Self {
        std::fs::write(self.dir.path().join("repo/.lpm.yml"), text).unwrap();
        self
    }

    fn global(self, text: &str) -> Self {
        std::fs::write(self.ctx.global_path(), text).unwrap();
        self
    }

    /// Each file's layer with its errors and the lines they are on.
    fn checked(&self) -> Vec<(&'static str, Vec<(String, Option<usize>)>)> {
        let checked = check(&self.ctx, "shop").unwrap();
        checked
            .into_iter()
            .map(|c| {
                let lines = c.places.iter().map(|p| p.line);
                (c.layer, c.report.errors.into_iter().zip(lines).collect())
            })
            .collect()
    }
}

const WEB: &str = "services:\n  web: npm run dev\n";

#[test]
fn every_file_the_project_reads_is_checked() {
    let shop = Shop::new(&format!("extends: [base]\n{WEB}"));
    assert_eq!(shop.checked(), [("project", vec![])]);
    let shop = shop
        .repo("actions:\n  seed:\n    cmd: make seed\n    timeout: 5\n")
        .global("extends: [more]\n");
    for name in ["base", "more"] {
        std::fs::write(
            shop.ctx.templates_dir().join(format!("{name}.yml")),
            "actions: {}\n",
        )
        .unwrap();
    }
    assert_eq!(
        shop.checked(),
        [
            ("project", vec![]),
            (
                "repo",
                vec![("config.actions.seed.timeout: unknown field".into(), Some(4))]
            ),
            ("global", vec![]),
            ("template", vec![]),
            ("template", vec![]),
        ]
    );
}

#[test]
fn what_is_wrong_once_together_goes_to_the_file_it_is_in() {
    let shop = Shop::new(WEB).repo("services:\n  api:\n    cmd: x\n    dependsOn: [db]\n");
    assert_eq!(
        shop.checked(),
        [
            ("project", vec![]),
            (
                "repo",
                vec![(
                    "config.services.api.dependsOn: unknown service \"db\"".into(),
                    Some(4)
                )]
            ),
        ]
    );
}

#[test]
fn a_file_that_cannot_be_read_is_the_only_one_blamed() {
    let shop = Shop::new(WEB).repo("actions:\n  a:\n    cmd: x\n   label: y\n");
    let checked = shop.checked();
    assert_eq!(checked[0], ("project", vec![]));
    let (layer, errors) = &checked[1];
    assert_eq!((*layer, errors.len()), ("repo", 1));
    assert!(
        errors[0].0.starts_with("config: invalid YAML") && errors[0].1.is_some(),
        "{errors:?}"
    );
}

#[test]
fn each_file_is_listed_with_its_result() {
    let shop = Shop::new(WEB)
        .repo("actions:\n  seed:\n    cmd: make seed\n    timeout: 5\n")
        .global("actions: {}\n");
    let checked = check(&shop.ctx, "shop").unwrap();
    let text = shown(&Style { on: false }, &checked);
    let lines: Vec<&str> = text.lines().collect();
    assert!(lines[0].starts_with("  ✓ project   ") && lines[0].ends_with("shop.yml"));
    assert!(lines[1].starts_with("  ✗ repo      ") && lines[1].ends_with(".lpm.yml"));
    assert!(lines[2].starts_with("  ✓ global    "));
    assert_eq!(lines[3], "");
    assert!(lines[4].ends_with(".lpm.yml:4   timeout: 5"), "{text}");
    assert_eq!(
        lines[5],
        "error: config.actions.seed.timeout: unknown field"
    );
    assert_eq!(lines.len(), 6);
}

#[test]
fn a_name_is_a_file_only_when_it_looks_like_one() {
    for path in [
        "shop.yml",
        "./shop",
        "a/b",
        "/x/.lpm.yml",
        ".lpm.yml",
        "x.yaml",
    ] {
        assert!(is_path(Path::new(path)), "{path}");
    }
    for name in ["shop", "shop.web", "shop-k3F9ab"] {
        assert!(!is_path(Path::new(name)), "{name}");
    }
}
