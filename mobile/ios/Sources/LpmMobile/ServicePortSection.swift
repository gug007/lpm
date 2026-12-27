import SwiftUI

/// The port a service listens on, who else has it, and what a start does when it is
/// busy. A port someone has can still be saved as typed.
struct ServicePortSection: View {
    @Binding var port: String
    /// "" (ask), "free" or "fail".
    @Binding var conflict: String
    let claim: PortClaim?
    /// The port a copy runs this service on, when its own ports moved it.
    let runsOn: Int?
    @FocusState private var focused: Bool

    var body: some View {
        Section {
            LabeledContent("Port") {
                TextField("Port", text: $port, prompt: Text("3000"))
                    .keyboardType(.numberPad)
                    .multilineTextAlignment(.trailing)
                    .focused($focused)
            }
            .contentShape(Rectangle())
            .onTapGesture { focused = true }
            if let claim {
                Label {
                    Text(claim.text)
                } icon: {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
                }
                .font(.subheadline)
                if claim.next > 0 {
                    Button("Use \(String(claim.next))") {
                        Haptics.tap()
                        port = String(claim.next)
                    }
                }
            }
        } footer: {
            Text(hint)
        }
        if !port.allSatisfy(\.isWhitespace) {
            Section {
                Picker("When the port is busy", selection: $conflict) {
                    Text("Ask").tag("")
                    Text("Free it").tag("free")
                    Text("Don't start").tag("fail")
                }
            } footer: {
                Text(conflictHint)
            }
        }
    }

    private var conflictHint: String {
        switch conflict {
        case "free": return "Frees the port automatically before starting."
        case "fail": return "Won't start while the port is in use."
        default: return "Asks before freeing the port."
        }
    }

    private var hint: String {
        let what = "Optional. Lets lpm warn you when it is taken, and give each duplicate its own."
        return runsOn.map { "\(what) This copy runs it on \(String($0))." } ?? what
    }
}
