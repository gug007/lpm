import SwiftUI

extension View {
    /// Every project action in a sheet. It hangs off the screen, not the nav-bar
    /// button: a sheet presented from inside the bar takes the bar's color scheme,
    /// which the terminal screen forces dark.
    func projectActionsSheet(project: Project, isPresented: Binding<Bool>,
                             onRun: @escaping (Action) -> Void,
                             onRunWith: @escaping (Action, [String: String]) -> Void) -> some View {
        modifier(ProjectActionsSheetHost(project: project, isPresented: isPresented, onRun: onRun,
                                         onRunWith: onRunWith))
    }
}

/// The picked action runs after the sheet closes, because the run flow may
/// present a sheet of its own.
private struct ProjectActionsSheetHost: ViewModifier {
    let project: Project
    @Binding var isPresented: Bool
    let onRun: (Action) -> Void
    let onRunWith: (Action, [String: String]) -> Void
    @Environment(AppModel.self) private var model
    @State private var picked: Action?
    @State private var pickedValues: [String: String]?

    func body(content: Content) -> some View {
        content.sheet(isPresented: $isPresented, onDismiss: runPicked) {
            ProjectActionsSheet(project: project, onPick: { action in
                picked = action
                pickedValues = nil
                isPresented = false
            }, onPickWith: { action, values in
                picked = action
                pickedValues = values
                isPresented = false
            })
            .environment(model)
        }
    }

    private func runPicked() {
        guard let action = picked else { return }
        picked = nil
        if let values = pickedValues {
            pickedValues = nil
            onRunWith(action, values)
        } else {
            onRun(action)
        }
    }
}
