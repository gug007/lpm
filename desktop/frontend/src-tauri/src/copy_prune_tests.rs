use super::*;

struct Tree(tempfile::TempDir);

impl Tree {
    fn new() -> Self {
        Self(tempfile::tempdir().unwrap())
    }

    fn repo() -> Self {
        let tree = Self::new();
        tree.git(".", &["init", "-q"]);
        tree
    }

    fn root(&self) -> &Path {
        self.0.path()
    }

    fn git(&self, dir: &str, args: &[&str]) {
        let dir = self.root().join(dir);
        crate::git::git_out(&dir.to_string_lossy(), args).unwrap();
    }

    fn write(&self, rel: &str, text: &str) -> &Self {
        let path = self.root().join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
        self
    }

    fn skips(&self, rel: &str) -> bool {
        self.skips_with(rel, false)
    }

    fn skips_with(&self, rel: &str, skip_node_modules: bool) -> bool {
        let path = self.root().join(rel);
        let kind = std::fs::symlink_metadata(&path).unwrap().file_type();
        Prune::of(self.root(), skip_node_modules).skips(&path, kind)
    }
}

#[test]
fn a_build_folder_git_tracks_something_in_is_the_users() {
    let tree = Tree::repo();
    tree.write(".gitignore", "dist\nbuild\n")
        .write("dist/index.js", "x")
        .write("web/build/out.js", "x");
    tree.git(".", &["add", "-f", "dist/index.js"]);
    assert!(!tree.skips("dist"));
    assert!(tree.skips("web/build"));
}

#[test]
fn a_build_folder_with_new_files_git_offers_to_commit_is_the_users() {
    let tree = Tree::repo();
    tree.write(".gitignore", "target\n")
        .write("lib/out/new.js", "x")
        .write("target/debug/build/app", "x");
    assert!(!tree.skips("lib/out"));
    assert!(tree.skips("target"));
}

#[test]
fn a_cache_is_left_behind_even_when_nobody_ignored_it() {
    let tree = Tree::repo();
    tree.write(".next/build/page.js", "x")
        .write("__pycache__/a.pyc", "x");
    assert!(tree.skips(".next"));
    assert!(tree.skips("__pycache__"));
}

#[test]
fn a_file_with_a_build_folders_name_is_never_a_cache() {
    let tree = Tree::new();
    tree.write("build", "#!/bin/sh\n");
    assert!(!tree.skips("build"));
}

#[test]
fn a_project_outside_git_goes_by_name_alone() {
    let tree = Tree::new();
    tree.write("dist/index.js", "x").write("src/a.js", "x");
    assert!(tree.skips("dist"));
    assert!(!tree.skips("src"));
}

#[test]
fn a_repository_inside_the_project_answers_for_its_own_folders() {
    let tree = Tree::new();
    tree.write("api/dist/index.js", "x")
        .write("web/dist/index.js", "x");
    tree.git("api", &["init", "-q"]);
    tree.git("api", &["add", "dist/index.js"]);
    assert!(!tree.skips("api/dist"));
    assert!(tree.skips("web/dist"));
    let repos = Prune::of(tree.root(), false).repos().to_vec();
    assert_eq!(repos, [tree.root().join("api")]);
}

#[test]
fn node_modules_go_only_when_the_copy_installs_its_own() {
    let tree = Tree::repo();
    tree.write("node_modules/pkg/dist/index.js", "x");
    assert!(!tree.skips("node_modules"));
    assert!(tree.skips_with("node_modules", true));
}
