import SwiftUI

/// Says why a change to an automation didn't go through.
private struct AutomationErrorAlert: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content.alert("Couldn't update automation", isPresented: presented) {
            Button("OK", role: .cancel) { model.automationError = nil }
        } message: {
            Text(model.automationError ?? "")
        }
    }

    private var presented: Binding<Bool> {
        Binding(get: { model.automationError != nil }, set: { if !$0 { model.automationError = nil } })
    }
}

extension View {
    func automationErrorAlert() -> some View { modifier(AutomationErrorAlert()) }
}
