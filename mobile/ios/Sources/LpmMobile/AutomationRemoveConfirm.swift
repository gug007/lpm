import SwiftUI

/// Asks before an automation is removed from the list, in the editor's words.
struct AutomationRemoveConfirm: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var removing: AutomationJob?

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Delete “\(removing?.displayName ?? "")”?", isPresented: asking,
                                titleVisibility: .visible, presenting: removing) { job in
                Button("Delete", role: .destructive) { remove(job, copies: false) }
                if job.duplicate {
                    Button("Delete with the copies its runs created", role: .destructive) { remove(job, copies: true) }
                }
                Button("Cancel", role: .cancel) {}
            } message: { job in
                Text(automationRemoveNote(source: job.source))
            }
    }

    private func remove(_ job: AutomationJob, copies: Bool) {
        Haptics.warning()
        model.removeAutomation(job, copies: copies)
    }

    private var asking: Binding<Bool> {
        Binding(get: { removing != nil }, set: { if !$0 { removing = nil } })
    }
}

func automationRemoveNote(source: String) -> String {
    source == "global"
        ? "Remove it from every project. This can't be undone."
        : "Remove it from this project. This can't be undone."
}
