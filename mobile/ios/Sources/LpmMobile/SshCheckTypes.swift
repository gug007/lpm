import Foundation

/// Why a server or its folder can't be reached (PROTOCOL.md, `checkSshProject`).
struct SshFault: Equatable {
    enum Field: String { case host, user, port, key, dir }

    /// The field to fix, nil when none of them explains it.
    let field: Field?
    let words: String
}

/// What stands between the Mac and a server, for the person to answer.
enum SshQuestion: Equatable {
    /// One the Mac has never connected to.
    case trust(keyType: String?, fingerprint: String?)
    /// One that isn't the one the Mac knows, and the command that forgets the old one.
    case changed(command: String?)
}

/// What the Mac found when it tried an SSH project's login and folder.
enum SshCheckAnswer: Equatable {
    case good
    case fault(SshFault)
    case question(SshQuestion)

    init(_ o: [String: Any]) {
        if let needs = o["needs"] as? [String: Any], needs["kind"] as? String == "trustHost" {
            self = .question(.trust(keyType: needs["keyType"] as? String, fingerprint: needs["fingerprint"] as? String))
        } else if let identity = o["identity"] as? [String: Any] {
            self = .question(.changed(command: identity["command"] as? String))
        } else if let fault = o["fault"] as? [String: Any] {
            self = .fault(SshFault(field: SshFault.Field(rawValue: fault["field"] as? String ?? ""),
                                   words: fault["words"] as? String ?? "Connection failed"))
        } else if let error = o["error"] as? String {
            self = .fault(SshFault(field: nil, words: error))
        } else {
            self = .good
        }
    }
}

extension Wire {
    /// Try an SSH project's login and folder before `createSshProject`. `trustHost`
    /// goes with it once the person trusts a server the Mac has never connected to.
    static func checkSshProject(reqId: String, ssh: SshTarget, trustHost: Bool) -> String {
        json(["t": "checkSshProject", "reqId": reqId, "ssh": ssh.payload, "trustHost": trustHost])
    }
}
