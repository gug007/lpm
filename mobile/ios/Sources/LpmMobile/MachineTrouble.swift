import Foundation

/// What is wrong with another computer in the projects list, in the desktop
/// sidebar's few words, and the one step most likely to bring it back
/// (PROTOCOL.md, `trouble`).
struct MachineTrouble: Equatable {
    enum Step: String {
        case wake, reconnect
        /// Only pairing again helps.
        case pairAgain
        /// Only its settings on the Mac help.
        case settings
    }

    let text: String
    /// Not working, rather than on its way or merely slow.
    var isProblem = true
    var step: Step?

    static let connecting = MachineTrouble(text: "Connecting…", isProblem: false)
    static let waking = MachineTrouble(text: "Waking it…", isProblem: false)
    static let didntWake = MachineTrouble(text: "Didn't wake", step: .wake)

    /// Why a computer may not have woken, in the desktop's words (peerStatus.ts).
    static func wakeHint(platform: String?) -> String {
        platform == "macos"
            ? "It may be shut down or running on battery, or Wake for network access may be off in its Battery or Energy settings."
            : "It may be shut down or running on battery, or its network card may not be set to wake it."
    }

    init(text: String, isProblem: Bool = true, step: Step? = nil) {
        self.text = text
        self.isProblem = isProblem
        self.step = step
    }

    init?(_ o: [String: Any]?) {
        guard let text = o?["text"] as? String, !text.isEmpty else { return nil }
        self.init(text: text, isProblem: o?["tone"] as? String == "error",
                  step: (o?["step"] as? String).flatMap(Step.init))
    }

    /// Why this phone's own connection to a saved machine failed, with Wake only
    /// for one it has a way to wake.
    init(failure: String?, wakes: Bool) {
        switch failure {
        case LpmClient.unauthorizedError?, LpmClient.revokedError?, LpmClient.identityChangedError?:
            self.init(text: failure == LpmClient.identityChangedError ? "Identity changed" : "No longer authorized",
                      step: .pairAgain)
        case LpmClient.refusedError?:
            self.init(text: "lpm isn't answering", step: .reconnect)
        default:
            self.init(text: "Not responding", step: wakes ? .wake : .reconnect)
        }
    }

    /// What it says, with where to fix what can only be fixed on `mac`.
    func line(mac: String) -> String {
        switch step {
        case .pairAgain?: return "\(text). Pair it again in lpm on \(mac)."
        case .settings?: return "\(text). Check it in lpm on \(mac)."
        default: return text
        }
    }
}
