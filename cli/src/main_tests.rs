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
