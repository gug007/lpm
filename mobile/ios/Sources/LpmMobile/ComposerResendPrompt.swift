import SwiftUI

/// Send while the message box edits a sent prompt (`ComposerEditing`): asks first
/// when files changed since, has Claude Code stop and go back to before the prompt,
/// then has the composer send in its place. The desktop's edit and resend.
struct ComposerResendPrompt: ViewModifier {
    @Binding var resend: ComposerResend?
    let rewind: (ConversationRewind.Plan, Bool) async -> String?
    /// Sends what's typed on the composer tab, by its id, once Claude has gone back.
    let onRewound: (UUID) -> Void
    @State private var failure: String?

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Rewind and resend this prompt?", isPresented: asking, titleVisibility: .visible,
                                presenting: resend) { request in
                Button("Code and Chat", role: request.plan.files?.whole == true ? .destructive : nil) {
                    run(request, code: true)
                }
                Button("Chat Only") { run(request, code: false) }
                Button("Cancel", role: .cancel) {}
            } message: { request in
                Text(ConversationRewindPrompt.message(request.plan))
            }
            .alert("Couldn't Rewind", isPresented: failed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(failure ?? "")
            }
            .onChange(of: resend) { _, request in
                if let request, !request.rewinding, !request.asks { run(request, code: false) }
            }
    }

    private var asking: Binding<Bool> {
        Binding(get: { resend.map { $0.asks && !$0.rewinding } ?? false },
                set: { if !$0, resend?.rewinding == false { resend = nil } })
    }

    private var failed: Binding<Bool> {
        Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })
    }

    private func run(_ request: ComposerResend, code: Bool) {
        var request = request
        request.rewinding = true
        resend = request
        Task {
            let error = await rewind(request.plan, code)
            resend = nil
            if let error {
                Haptics.warning()
                failure = error
            } else {
                onRewound(request.tab)
            }
        }
    }
}
