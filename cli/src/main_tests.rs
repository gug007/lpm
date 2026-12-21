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
