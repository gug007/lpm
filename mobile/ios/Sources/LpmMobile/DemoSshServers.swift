import Foundation

/// The servers of the demo Mac's ~/.ssh/config. Each takes only the login saved for
/// it; any other server is one the Mac has never connected to.
extension DemoServer {
    static let sshHosts: [[String: Any]] = [
        ["name": "dev-server", "hostName": "dev-server.local", "user": "demo",
         "port": 22, "identityFile": ""],
        ["name": "staging", "hostName": "staging.internal", "user": "deploy",
         "port": 22, "identityFile": "~/.ssh/id_ed25519"],
    ]

    func demoCheckSsh(_ o: [String: Any]) {
        let ssh = o["ssh"] as? [String: Any] ?? [:]
        let host = ssh["host"] as? String ?? ""
        var reply: [String: Any] = ["t": "checkSshProject", "reqId": o["reqId"] as? String ?? "", "ok": true]
        if let saved = Self.sshHosts.first(where: { $0["name"] as? String == host }) {
            if saved["user"] as? String != ssh["user"] as? String {
                reply["fault"] = ["field": "user", "words": "\(host) answered but refused the login: "
                    + "Permission denied (publickey). Check the user and the key."]
            }
        } else if o["trustHost"] as? Bool != true {
            reply["needs"] = ["kind": "trustHost", "keyType": "ED25519",
                              "fingerprint": "SHA256:p1dT6mVq0yXK3rWcZb8LhNfJ5sGuE2aQo7RtY9vMxDk"]
        }
        pushAfter(0.6, reply)
    }
}
