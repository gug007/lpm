//! The commands and files behind an action's popup. A command runs the way a
//! label's does (see `action_exec`), and every failure comes back as words a
//! card can show.
use crate::action_exec::{self, size_words, Failure};
use crate::config::SshSettings;
use std::path::Path;
use std::process::Stdio;

/// What `script` printed. A command still running after its time limit, or
/// printing more than `max` bytes, is stopped.
pub(crate) fn run(
    ssh: Option<&SshSettings>,
    dir: &str,
    script: &str,
    max: usize,
) -> Result<String, Failure> {
    if ssh.is_none() && !Path::new(dir).is_dir() {
        return Err(Failure::new(
            "couldn't start",
            format!("the folder {dir} doesn't exist"),
        ));
    }
    let mut cmd = action_exec::command(ssh, dir, script);
    cmd.stderr(Stdio::piped());
    action_exec::capture(cmd, max).map(|out| String::from_utf8_lossy(&out).into_owned())
}

/// A file's text and, when it's on this machine, where it is so a page can
/// load its own files beside it. A relative path is from `dir`. With `within`,
/// a resolved folder, a file on this machine is read only from inside it,
/// wherever a link in the path leads.
pub(crate) fn read_file(
    ssh: Option<&SshSettings>,
    dir: &str,
    path: &str,
    max: usize,
    within: Option<&Path>,
) -> Result<(String, Option<String>), String> {
    if let Some(ssh) = ssh {
        let script = format!("cat -- {}", crate::config::quote_remote_path(path));
        return run(Some(ssh), dir, &script, max)
            .map(|text| (text, None))
            .map_err(|e| format!("Couldn't read {path} on the host: {}.", e.words()));
    }
    let file = Path::new(dir)
        .join(crate::config::expand_home(path))
        .canonicalize()
        .map_err(|_| format!("Can't find {path}."))?;
    if within.is_some_and(|root| !file.starts_with(root)) {
        return Err(format!(
            "{path} is outside the project, and a popup from the repo's .lpm.yml reads only the repo's own files."
        ));
    }
    let meta = std::fs::metadata(&file).map_err(|_| format!("Can't find {path}."))?;
    if !meta.is_file() {
        return Err(format!("{path} isn't a file."));
    }
    if meta.len() > max as u64 {
        return Err(format!(
            "{path} is {}; a popup can be up to {}.",
            size_words(meta.len() as usize),
            size_words(max)
        ));
    }
    let bytes = std::fs::read(&file).map_err(|e| format!("Couldn't read {path}: {e}."))?;
    Ok((
        String::from_utf8_lossy(&bytes).into_owned(),
        Some(file.to_string_lossy().into_owned()),
    ))
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    fn dir() -> tempfile::TempDir {
        tempfile::tempdir().unwrap()
    }

    #[test]
    fn prints_whole_output() {
        let tmp = dir();
        let out = run(
            None,
            &tmp.path().to_string_lossy(),
            "printf 'a\\nb\\n'",
            1024,
        )
        .unwrap();
        assert_eq!(out, "a\nb\n");
    }

    #[test]
    fn a_failure_says_its_code_and_last_error_line() {
        let tmp = dir();
        let err = run(
            None,
            &tmp.path().to_string_lossy(),
            "echo first >&2; echo 'no token' >&2; exit 3",
            1024,
        )
        .unwrap_err();
        assert_eq!(err.words(), "exited with 3: no token");
        assert_eq!(err.said, "first\nno token");
    }

    #[test]
    fn too_much_output_is_stopped() {
        let tmp = dir();
        let err = run(None, &tmp.path().to_string_lossy(), "yes", 1024).unwrap_err();
        assert!(err.ended.starts_with("printed more than"), "{err:?}");
    }

    #[test]
    fn a_missing_folder_is_named() {
        let err = run(None, "/no/such/folder/here", "true", 1024).unwrap_err();
        assert!(err.said.contains("/no/such/folder/here"), "{err:?}");
    }

    #[test]
    fn reads_a_file_beside_the_folder_and_refuses_one_too_big() {
        let tmp = dir();
        std::fs::write(tmp.path().join("page.html"), "<p>hi</p>").unwrap();
        let root = tmp.path().to_string_lossy().into_owned();
        let (text, at) = read_file(None, &root, "page.html", 1024, None).unwrap();
        assert_eq!(text, "<p>hi</p>");
        assert!(at.unwrap().ends_with("page.html"));
        assert!(read_file(None, &root, "page.html", 4, None)
            .unwrap_err()
            .contains("up to"));
        assert_eq!(
            read_file(None, &root, "gone.html", 1024, None).unwrap_err(),
            "Can't find gone.html."
        );
    }

    #[test]
    fn a_repo_popup_reads_inside_the_project_only() {
        let outside = dir();
        let secret = outside.path().join("id_ed25519");
        std::fs::write(&secret, "key").unwrap();
        let project = dir();
        std::fs::create_dir(project.path().join("popups")).unwrap();
        std::fs::write(project.path().join("popups/data.json"), "{}").unwrap();
        std::os::unix::fs::symlink(&secret, project.path().join("link.json")).unwrap();
        let root = project.path().to_string_lossy().into_owned();
        let sub = project.path().join("popups").to_string_lossy().into_owned();
        let resolved = project.path().canonicalize().unwrap();
        let within = Some(resolved.as_path());

        assert_eq!(
            read_file(None, &sub, "data.json", 1024, within).unwrap().0,
            "{}"
        );
        assert_eq!(
            read_file(None, &root, "popups/data.json", 1024, within)
                .unwrap()
                .0,
            "{}"
        );
        let secret_path = secret.to_string_lossy().into_owned();
        for path in [
            secret_path.clone(),
            format!("../../../../../../..{secret_path}"),
            "link.json".into(),
        ] {
            let err = read_file(None, &root, &path, 1024, within).unwrap_err();
            assert!(err.contains("outside the project"), "{path}: {err}");
        }
        assert_eq!(
            read_file(None, &root, "link.json", 1024, None).unwrap().0,
            "key"
        );
    }
}
