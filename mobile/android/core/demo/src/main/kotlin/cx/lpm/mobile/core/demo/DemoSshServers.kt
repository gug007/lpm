package cx.lpm.mobile.core.demo

// The servers of the demo Mac's ~/.ssh/config. Each takes only the login saved for it; any
// other server is one the Mac has never connected to (iOS `DemoSshServers.swift`).

internal val DEMO_SSH_HOSTS: List<Dict> = listOf(
    mapOf(
        "name" to "dev-server",
        "hostName" to "dev-server.local",
        "user" to "demo",
        "port" to 22,
        "identityFile" to ""
    ),
    mapOf(
        "name" to "staging",
        "hostName" to "staging.internal",
        "user" to "deploy",
        "port" to 22,
        "identityFile" to "~/.ssh/id_ed25519"
    )
)

internal fun DemoServer.demoCheckSsh(o: Dict) {
    val ssh = o.dict("ssh") ?: emptyMap()
    val host = ssh.string("host") ?: ""
    val reply = mutableMapOf<String, Any?>(
        "t" to "checkSshProject",
        "reqId" to (o.string("reqId") ?: ""),
        "ok" to true
    )
    val saved = DEMO_SSH_HOSTS.firstOrNull { it.string("name") == host }
    if (saved == null && o.bool("trustHost") != true) {
        reply["needs"] = mapOf(
            "kind" to "trustHost",
            "keyType" to "ED25519",
            "fingerprint" to "SHA256:p1dT6mVq0yXK3rWcZb8LhNfJ5sGuE2aQo7RtY9vMxDk"
        )
    } else if (saved != null && saved.string("user") != ssh.string("user")) {
        reply["fault"] = mapOf(
            "field" to "user",
            "words" to "$host answered but refused the login: Permission denied (publickey). " +
                "Check the user and the key."
        )
    }
    pushAfter(0.6, reply)
}
