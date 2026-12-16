import SwiftUI

/// The same for an action running in the background, under its status.
struct TellWhenRunRow: View {
    @Environment(AppModel.self) private var model
    let run: BackgroundRunInfo

    var body: some View {
        Toggle(isOn: Binding(
            get: { model.tellWhen.isArmed(run.runId) },
            set: { $0 ? model.tellWhen.tell(run) : model.tellWhen.cancel(runId: run.runId) }
        )) {
            Label(TellWhenMenuItem.title, systemImage: "bell")
                .font(.subheadline)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
        .background(.bar)
    }
}
