import Foundation

/// The part of someone's own config that can go into the repo's .lpm.yml: its
/// services, actions and profiles, without the values of their variables. The Mac
/// works it out (sharedsetup.rs), as the desktop's `sharedSetup` does.
struct SharedSetup: Equatable {
    struct LeftOut: Equatable {
        /// The service or action they belong to.
        let owner: String
        let names: [String]
    }

    let yaml: String
    let leftOut: [LeftOut]

    init?(_ o: [String: Any]?) {
        guard let o, let yaml = o["yaml"] as? String, !yaml.isEmpty else { return nil }
        self.yaml = yaml
        leftOut = (o["leftOut"] as? [[String: Any]] ?? []).compactMap {
            guard let owner = $0["owner"] as? String, let names = $0["names"] as? [String], !names.isEmpty else { return nil }
            return LeftOut(owner: owner, names: names)
        }
    }

    /// Which variables stayed behind, never what they hold; nil when none did.
    var leftOutText: String? {
        let count = leftOut.reduce(0) { $0 + $1.names.count }
        guard count > 0 else { return nil }
        let which = leftOut.map { "\(joinedWords($0.names)) of \($0.owner)" }.joined(separator: "; ")
        return "\(count == 1 ? "1 variable was" : "\(count) variables were") left out, as anyone with the code could read "
            + "\(count == 1 ? "its value" : "their values"): \(which)."
    }
}

/// What an empty shared file can start from. The Mac says it only for one that is
/// missing or blank, and an older one never does.
struct SharedStart: Equatable {
    /// Nil when the project has nothing of its own to copy.
    let setup: SharedSetup?

    init?(_ reply: [String: Any]) {
        guard let setup = reply["setup"] else { return nil }
        self.setup = SharedSetup(setup as? [String: Any])
    }
}
