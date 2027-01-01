use super::*;

#[test]
fn wait_takes_only_a_port_that_can_listen() {
    for port in ["0", "-1", "70000"] {
        assert!(
            Cli::try_parse_from(["lpm", "wait", "--port", port]).is_err(),
            "{port}"
        );
    }
    assert!(Cli::try_parse_from(["lpm", "wait", "--port", "5173"]).is_ok());
}

#[test]
fn wait_refuses_a_timeout_it_would_not_keep() {
    let parses = |t: &str| Cli::try_parse_from(["lpm", "wait", "--timeout", t]).is_ok();
    assert!(!parses("0") && !parses("3601") && !parses("7200"));
    assert!(parses("1") && parses("3600"));
}

/// A Windows main thread has 1 MB of stack.
#[test]
fn the_command_tree_is_built_within_a_small_stack() {
    let built = std::thread::Builder::new()
        .stack_size(1024 * 1024)
        .spawn(|| command().build())
        .unwrap();
    assert!(built.join().is_ok());
}
