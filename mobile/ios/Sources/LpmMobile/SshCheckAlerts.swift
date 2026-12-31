import SwiftUI
import UIKit

/// What trying a server before its project is added came to: what to fix, or
/// what only the person can answer.
struct SshCheckAlerts: ViewModifier {
    @Environment(AppModel.self) private var model
    let host: String

    private var check: SshCheckStore { model.sshCheck }

    func body(content: Content) -> some View {
        @Bindable var check = check
        content
            .alert("Couldn't add project", isPresented: $check.tellingFault) {
                Button("Add Anyway") { check.addAnyway() }
                Button("OK", role: .cancel) {}
            } message: {
                Text(check.fault?.words ?? "")
            }
            .alert(title, isPresented: asking) {
                switch check.question {
                case .trust:
                    Button("Trust and Continue") { check.trust() }
                    Button("Cancel", role: .cancel) { check.clear() }
                case .changed(let command):
                    if let command {
                        Button("Copy Command") {
                            UIPasteboard.general.string = command
                            check.clear()
                        }
                    }
                    Button("OK", role: .cancel) { check.clear() }
                case nil:
                    EmptyView()
                }
            } message: {
                Text(message)
            }
    }

    // The buttons clear the question themselves: trusting asks again right away.
    private var asking: Binding<Bool> {
        Binding(get: { check.question != nil }, set: { _ in })
    }

    private var title: String {
        if case .changed = check.question { return "\(host) doesn't match the identity your Mac saved for it" }
        return "Your Mac hasn't connected to \(host) before"
    }

    private var message: String {
        switch check.question {
        case .trust(let type, let fingerprint?):
            let ask = "Trust it only if this is \(host)'s \(type.map { "\($0) " } ?? "")key fingerprint:\n\(fingerprint)"
            guard let type else { return ask }
            return ask + "\n\nOn \(host), ssh-keygen -lf /etc/ssh/ssh_host_\(type.lowercased())_key.pub shows it."
        case .trust:
            return "lpm couldn't read its fingerprint to show you. Trust it only if you're sure this is the right machine."
        case .changed(let command):
            let fix = command.map { "run this on your Mac and try again:\n\($0)" }
                ?? "remove its old entry from ~/.ssh/known_hosts on your Mac and try again."
            return "If you reinstalled \(host), or its address moved to another machine, \(fix)\n\n"
                + "If neither is true, don't connect. Someone may be intercepting the connection."
        case nil:
            return ""
        }
    }
}
