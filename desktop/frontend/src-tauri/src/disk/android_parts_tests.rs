use super::*;

fn write(file: PathBuf, said: &str) {
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    std::fs::write(file, said).unwrap();
}

fn ndk(sdk: &Path, version: &str, release: &str) {
    let said = format!("Pkg.Desc = Android NDK\nPkg.ReleaseName = {release}\n");
    write(
        sdk.join("ndk").join(version).join("source.properties"),
        &said,
    );
}

fn left(sdk: &Path, lines: &[String], roots: &[PathBuf]) -> Vec<String> {
    let mut left: Vec<String> = unused(sdk, lines, roots, |_| true)
        .unwrap()
        .into_iter()
        .map(|part| part.package)
        .collect();
    left.sort();
    left
}

#[test]
fn an_ndk_goes_unless_it_is_the_newest_or_something_names_it() {
    let (sdk, project) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let root = [project.path().to_path_buf()];
    ndk(sdk.path(), "9.4.1", "r9");
    ndk(sdk.path(), "21.9.1234567", "r21z");
    ndk(sdk.path(), "30.0.16248370", "r30");
    let old = "ndk;21.9.1234567";
    assert_eq!(left(sdk.path(), &[], &root), [old, "ndk;9.4.1"]);

    write(
        project.path().join("app/build.gradle.kts"),
        "ndkVersion = \"21.9.1234567\"\n",
    );
    assert_eq!(left(sdk.path(), &[], &root), ["ndk;9.4.1"]);
    write(project.path().join("app/build.gradle.kts"), "\n");
    write(project.path().join("ci/setup.sh"), "download ndk_r21z2\n");
    assert_eq!(left(sdk.path(), &[], &root), [old, "ndk;9.4.1"]);
    write(
        project.path().join("ci/setup.sh"),
        "curl android-ndk r21z.zip\n",
    );
    assert_eq!(left(sdk.path(), &[], &root), ["ndk;9.4.1"]);

    let clang = sdk.path().join("ndk/9.4.1/toolchains/clang");
    assert!(left(sdk.path(), &[format!("{} -c a.c", clang.display())], &root).is_empty());
}

#[test]
fn parts_are_named_as_android_names_them() {
    let sdk = tempfile::tempdir().unwrap();
    ndk(sdk.path(), "21.9.1234567", "r21z");
    assert_eq!(ndks(sdk.path())[0].1.name, "NDK r21z (21.9.1234567)");
    let wear = sdk
        .path()
        .join("system-images/android-36/android-wear/arm64-v8a");
    write(
        wear.join("package.xml"),
        "<display-name>Wear OS 6.0 ARM 64 v8a System Image</display-name>",
    );
    let part = images(sdk.path()).pop().unwrap();
    assert_eq!(
        part.package,
        "system-images;android-36;android-wear;arm64-v8a"
    );
    assert_eq!(part.name, "Wear OS 6.0 ARM 64 v8a System Image, API 36");
}

#[cfg(unix)]
#[test]
fn a_remover_that_leaves_it_there_has_failed() {
    use std::os::unix::fs::PermissionsExt;
    let sdk = tempfile::tempdir().unwrap();
    ndk(sdk.path(), "21.9.1234567", "r21z");
    let part = ndks(sdk.path()).pop().unwrap().1;
    let manager = sdk.path().join("sdkmanager");
    let says = |script: &str| {
        std::fs::write(&manager, format!("#!/bin/sh\n{script}\n")).unwrap();
        std::fs::set_permissions(&manager, std::fs::Permissions::from_mode(0o755)).unwrap();
        uninstall(&manager, None, sdk.path(), &part)
    };
    let why = says("echo 'Warning: Unable to find package ndk;21.9.1234567'").unwrap_err();
    assert!(
        why.ends_with("Unable to find package ndk;21.9.1234567"),
        "{why}"
    );
    let removes = r#"root=${1#--sdk_root=}; [ "$2" = --uninstall ] && rm -r "$root/ndk/${3#ndk;}""#;
    assert_eq!(says(removes), Ok(()));
    assert!(!part.folder.exists());
}
