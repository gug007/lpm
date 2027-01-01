use super::*;

fn job(run: &str) -> JobResolved {
    let text = format!("schedule: {{ every: 6h }}\nrun: {run}");
    let def: JobDef = serde_norway::from_str(&text).unwrap();
    resolve_job("", "t", &def).unwrap()
}

fn prompt(text: &str) -> JobResolved {
    job(&format!("{{ agent: codex, prompt: {text:?} }}"))
}

#[test]
fn only_a_prompt_that_starts_with_a_name_names_a_skill() {
    let named = |text: &str| named_in(&prompt(text));
    assert_eq!(named("/review-changes"), Some("review-changes".into()));
    assert_eq!(
        named("  /Fix-Ticket LPM-1 today"),
        Some("fix-ticket".into())
    );
    assert_eq!(named("/tmp/out.log is growing"), None);
    assert_eq!(named("/plugin:command"), None);
    assert_eq!(named("Run /review-changes"), None);
    assert_eq!(named_in(&job("{ cmd: /review-changes }")), None);
}

#[test]
fn filling_a_skill_in_changes_nothing_else() {
    let job = prompt("/review-changes");
    let filled = with_prompt(&job, "Look for bugs.".into());
    assert_eq!(prompt_of(&filled.run), Some("Look for bugs."));
    assert_eq!(with_prompt(&filled, "/review-changes".into()).run, job.run);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn each_run_reads_the_skill_again_and_says_when_it_cant() {
    let dir = tempfile::tempdir().unwrap();
    std::env::set_var(config::DIR_ENV, dir.path().join("lpm"));
    let (web, copy) = (dir.path().join("web"), dir.path().join("web-2"));
    let skills = web.join(".agents/skills");
    std::fs::create_dir_all(&copy).unwrap();
    std::fs::create_dir_all(dir.path().join("lpm/projects")).unwrap();
    for (name, root) in [("web", &web), ("web-2", &copy)] {
        let text = format!("name: {name}\nroot: {}\n", root.display());
        std::fs::write(config::project_path(name), text).unwrap();
    }
    let save = |name: &str, body: &str| {
        let at = skills.join(name);
        std::fs::create_dir_all(&at).unwrap();
        let text =
            format!("---\nname: {name}\ndescription: d\nmetadata:\n  lpm-created: \"true\"\n---\n\n{body}\n");
        std::fs::write(at.join("SKILL.md"), text).unwrap();
    };
    save("tidy-up", "Tidy {{project}}.");
    save("fix-ticket", "Fix {{ticket}}.");

    let (key, root) = ("web/t", web.to_string_lossy().into_owned());
    let mut st = JobState::default();
    let run = |text: &str, target: &str, st: &JobState| {
        look(key, target, &root, &prompt(text), st).map(|f| f.map(|f| f.text))
    };
    notice(key, &mut st, &prompt("/tidy-up"));
    assert_eq!(run("/tidy-up", "web", &st), Ok(Some("Tidy web.".into())));
    assert_eq!(
        run("/tidy-up", "web-2", &st),
        Ok(Some("Tidy web-2.".into()))
    );
    save("tidy-up", "Tidy all of {{project}}.");
    assert_eq!(
        run("/tidy-up", "web", &st),
        Ok(Some("Tidy all of web.".into()))
    );
    assert_eq!(
        run("/fix-ticket", "web", &st),
        Err("/fix-ticket is missing {{ticket}}. Run it as /fix-ticket <ticket>.".into())
    );
    assert_eq!(
        run("/fix-ticket LPM-1", "web", &st),
        Ok(Some("Fix LPM-1.".into()))
    );
    assert_eq!(run("/compact", "web", &st), Ok(None), "the agent's own");

    std::fs::remove_dir_all(skills.join("tidy-up")).unwrap();
    assert_eq!(
        run("/tidy-up", "web", &st),
        Err("/tidy-up isn't one of your skills anymore, so the run didn't start.".into())
    );
    assert_eq!(
        problem(key, &root, &prompt("/tidy-up"), &st),
        run("/tidy-up", "web", &st).err()
    );
}
