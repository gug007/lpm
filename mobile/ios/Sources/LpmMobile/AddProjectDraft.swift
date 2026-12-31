import Foundation

/// The in-flight state for all three modes of the add-project sheet. Each mode
/// reads only the fields it needs; keeping them in one struct means switching
/// modes preserves what was typed. `nameEdited` latches once the user types their
/// own name so the auto-derived name stops overwriting it.
struct AddProjectDraft {
    static let manualHostPick = "__manual__"

    var localRoot = ""

    var cloneUrl = ""
    var cloneParent = ""
    // The folders in cloneParent when it was picked, to tell a taken name.
    var cloneSiblings: [String] = []
    var branch = ""

    var hostPick = ""               // "" = nothing picked; manualHostPick = manual entry
    var host = ""
    var user = ""
    var port = "22"
    var identityFile = ""
    var remoteDir = ""
    private var hostLine: (line: String, host: String)?

    var name = ""
    var nameEdited = false

    var sshTarget: SshTarget {
        SshTarget(host: host.trimmed, user: user.trimmed, port: Int(port.trimmed) ?? 22,
                  key: identityFile.trimmed, dir: remoteDir.trimmed)
    }

    /// The line the connection's fields came from, until the host is another one.
    var hostCameFrom: String? {
        hostLine.flatMap { $0.host == host ? $0.line : nil }
    }

    /// Takes a whole ssh command left in Host apart into the fields. Only what it
    /// names replaces what is typed in the others.
    mutating func settleHost() {
        guard let target = SshHostLine.read(host) else { return }
        hostLine = (host.split(whereSeparator: \.isWhitespace).joined(separator: " "), target.host)
        host = target.host
        if !target.user.isEmpty { user = target.user }
        if target.port > 0 { port = String(target.port) }
        if !target.key.isEmpty { identityFile = target.key }
    }

    var settled: AddProjectDraft {
        var draft = self
        draft.settleHost()
        return draft
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
