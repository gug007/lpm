import SwiftUI

/// "Tell Me When It Finishes", ticked while the Mac will: the item in a plain
/// terminal's "…" menu, naming the command it's about.
struct TellWhenMenuItem: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo

    static let title = "Tell Me When It Finishes"

    var body: some View {
        if let run = model.tellWhen.run(in: term) {
            Toggle(isOn: Binding(
                get: { model.tellWhen.isArmed(term.id) },
                set: { $0 ? model.tellWhen.tell(run, in: term) : model.tellWhen.cancel(terminal: term.id) }
            )) {
                Label(Self.title, systemImage: "bell")
                if !run.name.isEmpty { Text(run.name) }
            }
        }
    }
}
