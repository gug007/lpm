import SwiftUI

/// Why a computer in the projects list isn't answering, under its name, with when
/// this phone last saw the projects listed for it.
struct MachineTroubleLine: View {
    let section: MachineSection
    let trouble: MachineTrouble
    /// The live Mac's name, for what can only be fixed on it.
    let mac: String

    var body: some View {
        (Text(section.step == nil ? trouble.line(mac: mac) : trouble.text).foregroundStyle(tint) + Text(seen))
            .font(.caption)
            .foregroundStyle(.secondary)
            .textCase(nil)
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)
    }

    private var seen: String { section.lastSeen.map { " · Last seen \($0.clockStamp)" } ?? "" }

    private var tint: Color {
        if trouble.isProblem { return .red }
        return section.isAway ? .secondary : .orange
    }
}
