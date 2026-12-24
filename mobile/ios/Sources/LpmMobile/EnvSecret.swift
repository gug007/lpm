import Foundation

/// An environment value that says where a secret is kept instead of holding it,
/// as the desktop's envSecret.ts reads it.
struct EnvSecret: Equatable {
    enum Store { case onePassword, keychain }

    let store: Store
    /// "Dev › Stripe › secret key"
    let place: String

    init?(_ value: String) {
        let text = value.trimmed
        let path: Substring
        if text.hasPrefix("op://") {
            store = .onePassword
            path = text.dropFirst(5).prefix { $0 != "?" }
        } else if text.hasPrefix("keychain://") {
            store = .keychain
            path = text.dropFirst(11)
        } else {
            return nil
        }
        place = path.split(separator: "/").map { String($0).trimmed }.filter { !$0.isEmpty }.joined(separator: " › ")
    }

    /// Whether a field's new text came from the keyboard, not from a paste.
    static func isTyped(_ new: String, over old: String) -> Bool {
        new.count <= old.count + 1
    }

    /// Named after the project as well, so two projects' DATABASE_URL stay two secrets.
    static func keychainReference(project: String, key: String) -> String {
        "keychain://\(project.isEmpty ? "" : project + "/")\(key.trimmed)"
    }
}

/// Where the computer a project runs on can keep secrets.
struct EnvSecretStores: Equatable {
    var keychain = "macos"
    var onePassword = true

    /// The store's own name, and how the menu names it.
    var keychainName: String {
        switch keychain {
        case "windows": return "Credential Manager"
        case "linux": return "Computer"
        default: return "Keychain"
        }
    }

    var keychainLabel: String {
        switch keychain {
        case "windows": return "Credential Manager on the PC"
        case "linux": return "Kept on the Computer"
        default: return "Keychain on the Mac"
        }
    }
}

struct EnvSecretState: Equatable {
    /// "found", "missing", "locked", "noTool", "failed", or "unknown" for one in
    /// 1Password nobody asked about yet.
    let state: String
    let message: String

    var isFound: Bool { state == "found" }

    var word: String? {
        switch state {
        case "found": return "Found"
        case "missing": return "Not found"
        case "locked": return "Locked"
        case "noTool": return "Not set up"
        case "failed": return "Can’t read"
        default: return nil
        }
    }
}

struct OnePasswordItem: Identifiable, Hashable {
    let id: String
    let title: String
    let vault: String
    let vaultId: String

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, let title = o["title"] as? String else { return nil }
        self.id = id
        self.title = title
        vault = o["vault"] as? String ?? ""
        vaultId = o["vaultId"] as? String ?? ""
    }
}

struct OnePasswordField: Identifiable, Hashable {
    let label: String
    let section: String
    let reference: String
    let secret: Bool

    var id: String { reference }

    init?(_ o: [String: Any]) {
        guard let label = o["label"] as? String, let reference = o["reference"] as? String else { return nil }
        self.label = label
        self.reference = reference
        section = o["section"] as? String ?? ""
        secret = o["secret"] as? Bool ?? false
    }
}

/// The answer to any of the four, paired with its request by `reqId`.
struct EnvSecretReply {
    let reqId: String
    let error: String?
    let stores: EnvSecretStores
    let states: [String: EnvSecretState]
    let items: [OnePasswordItem]
    let fields: [OnePasswordField]

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        error = o["ok"] as? Bool == true ? nil : o["error"] as? String ?? "The Mac couldn't do that."
        let kept = o["stores"] as? [String: Any] ?? [:]
        stores = EnvSecretStores(keychain: kept["keychain"] as? String ?? "macos",
                                 onePassword: kept["onePassword"] as? Bool ?? true)
        states = (o["states"] as? [String: [String: Any]] ?? [:]).mapValues {
            EnvSecretState(state: $0["state"] as? String ?? "unknown", message: $0["message"] as? String ?? "")
        }
        items = (o["items"] as? [[String: Any]] ?? []).compactMap(OnePasswordItem.init)
        fields = (o["fields"] as? [[String: Any]] ?? []).compactMap(OnePasswordField.init)
    }
}

extension Wire {
    static func envSecrets(project: String, values: [String], ask: Bool, reqId: String) -> String {
        json(["t": "envSecrets", "project": project, "values": values, "ask": ask, "reqId": reqId])
    }
    static func envSecretSave(project: String, reference: String, secret: String, reqId: String) -> String {
        json(["t": "envSecretSave", "project": project, "reference": reference, "secret": secret, "reqId": reqId])
    }
    static func onePasswordItems(project: String, reqId: String) -> String {
        json(["t": "onePasswordItems", "project": project, "reqId": reqId])
    }
    static func onePasswordFields(project: String, item: OnePasswordItem, reqId: String) -> String {
        json(["t": "onePasswordFields", "project": project, "item": item.id, "vault": item.vaultId, "reqId": reqId])
    }
}

fileprivate extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
