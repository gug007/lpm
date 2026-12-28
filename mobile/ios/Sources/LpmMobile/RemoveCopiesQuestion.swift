import SwiftUI

/// Asks before copies are removed, in a sheet that names the work only they have.
struct RemoveCopiesQuestion: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var removing: [Project]
    var merged = false
    var onRemoved: @MainActor () -> Void = {}

    func body(content: Content) -> some View {
        content.sheet(isPresented: Binding(get: { !removing.isEmpty }, set: { if !$0 { removing = [] } })) {
            RemoveCopiesSheet(copies: removing, merged: merged, onRemoved: onRemoved).environment(model)
        }
    }
}
