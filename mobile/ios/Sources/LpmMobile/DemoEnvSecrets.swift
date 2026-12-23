import Foundation

/// Demo Mode's 1Password and Keychain, for the service editor's secrets. Mirrored
/// in the Android demo.
extension DemoServer {
    private static let demoVault: [(title: String, vault: String, fields: [(String, Bool, String)])] = [
        ("AWS", "Dev", [("access key id", false, ""), ("secret access key", true, "")]),
        ("Postgres", "Dev", [("username", false, ""), ("password", true, ""), ("url", true, "")]),
        ("Stripe", "Dev", [("publishable key", false, ""), ("secret key", true, ""), ("secret key", true, "Live")]),
    ]

    func registerEnvSecretHandlers() {
        register("envSecrets") { [weak self] o in
            guard let self else { return }
            let ask = o["ask"] as? Bool ?? false
            var states: [String: Any] = [:]
            for value in o["values"] as? [String] ?? [] {
                guard let secret = EnvSecret(value) else { continue }
                states[value] = self.demoSecretState(value, secret, ask: ask)
            }
            self.answerSecrets(o, ["stores": ["keychain": "macos", "onePassword": true], "states": states],
                               after: ask ? 0.6 : 0.1)
        }
        register("envSecretSave") { [weak self] o in
            guard let self, let reference = o["reference"] as? String else { return }
            self.world.keptSecrets.insert(reference)
            self.answerSecrets(o, ["reference": reference], after: 0.2)
        }
        register("onePasswordItems") { [weak self] o in
            self?.answerSecrets(o, ["items": Self.demoVault.map {
                ["id": $0.title, "title": $0.title, "vault": $0.vault, "vaultId": $0.vault]
            }], after: 0.4)
        }
        register("onePasswordFields") { [weak self] o in
            let title = o["item"] as? String ?? ""
            self?.answerSecrets(o, ["item": title, "fields": Self.demoSecretFields(title)], after: 0.3)
        }
    }

    private static func demoSecretFields(_ title: String) -> [[String: Any]] {
        guard let item = demoVault.first(where: { $0.title == title }) else { return [] }
        return item.fields.map { label, secret, section in
            let path = [item.vault, title, section, label].filter { !$0.isEmpty }.joined(separator: "/")
            return ["label": label, "section": section, "secret": secret, "reference": "op://" + path]
        }
    }

    private func demoSecretState(_ value: String, _ secret: EnvSecret, ask: Bool) -> [String: Any] {
        if world.keptSecrets.contains(value) { return ["state": "found", "message": ""] }
        if secret.store == .keychain {
            return ["state": "missing", "message": ask ? "The keychain on this Mac has no “\(secret.place)”." : ""]
        }
        guard ask else { return ["state": "unknown", "message": ""] }
        let there = Self.demoVault.contains { item in
            Self.demoSecretFields(item.title).contains { $0["reference"] as? String == value }
        }
        guard there else { return ["state": "missing", "message": "1Password has no “\(secret.place)”."] }
        world.keptSecrets.insert(value)
        return ["state": "found", "message": ""]
    }

    private func answerSecrets(_ asked: [String: Any], _ found: [String: Any], after: TimeInterval) {
        var reply: [String: Any] = ["t": asked["t"] ?? "", "project": asked["project"] ?? "",
                                    "reqId": asked["reqId"] ?? NSNull(), "ok": true]
        reply.merge(found) { _, new in new }
        pushAfter(after, reply)
    }
}
