import SwiftUI

/// "Switch to main", the usual next step once a pull request is merged: the folder goes
/// back to its base branch with the latest commits. The sheet showing it closes once it
/// has, with `closesOnSwitch`.
struct GitSwitchToBaseRow: View {
    @Environment(AppModel.self) private var model
    let project: String
    let base: String

    private var switching: Bool { model.gitAuto.switching.contains(project) }

    var body: some View {
        Button {
            Haptics.tap()
            model.gitAuto.switchToBase(project, base: base)
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "arrow.trianglehead.branch").frame(width: 22)
                Text(switching ? "Switching to \(base)" : "Switch to \(base)")
                if switching {
                    Spacer()
                    ProgressView().controlSize(.small)
                }
            }
        }
        .disabled(switching)
    }
}

/// Closes the sheet once the folder is on the base branch, or says why it stayed.
/// `isActive` is false while another sheet over this one says it.
private struct ClosesOnSwitch: ViewModifier {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let isActive: Bool

    func body(content: Content) -> some View {
        content
            .alert(
                "Couldn't switch branch",
                isPresented: Binding(get: { isActive && model.gitAuto.switchError[project] != nil },
                                     set: { if !$0 { model.gitAuto.switchError[project] = nil } })
            ) {
                Button("OK", role: .cancel) { model.gitAuto.switchError[project] = nil }
            } message: {
                Text(model.gitAuto.switchError[project] ?? "")
            }
            .onChange(of: model.gitAuto.switchedTick[project]) { _, _ in dismiss() }
    }
}

extension View {
    func closesOnSwitch(_ project: String, isActive: Bool = true) -> some View {
        modifier(ClosesOnSwitch(project: project, isActive: isActive))
    }
}
