import SwiftUI

/// Asks before going back to before a prompt, saying what that undoes, then has
/// Claude Code rewind and puts the prompt back in the composer: the desktop's
/// ConversationRewind.tsx.
struct ConversationRewindPrompt: ViewModifier {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    @Binding var plan: ConversationRewind.Plan?
    /// Claude is going back, from here or from the composer's edit of a prompt.
    let busy: Bool
    let rewind: (ConversationRewind.Plan, Bool) async -> String?
    let onCompose: (String) -> Void
    @State private var failure: String?

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Rewind to before this prompt?", isPresented: asking, titleVisibility: .visible,
                                presenting: plan) { plan in
                if plan.changed > 0 {
                    Button("Code and Chat") { run(plan, code: true) }
                    Button("Chat Only") { run(plan, code: false) }
                } else {
                    Button("Rewind") { run(plan, code: false) }
                }
                Button("Cancel", role: .cancel) {}
            } message: { plan in
                Text(Self.message(plan))
            }
            .alert("Couldn't Rewind", isPresented: failed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(failure ?? "")
            }
            .overlay(alignment: .bottom) {
                if busy {
                    Label("Rewinding…", systemImage: "clock.arrow.circlepath")
                        .font(.footnote.weight(.semibold))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(.regularMaterial, in: Capsule())
                        .padding(.bottom, 12)
                }
            }
    }

    static func message(_ plan: ConversationRewind.Plan) -> String {
        guard plan.changed > 0 else {
            let left = plan.ran
                ? "Files stay as they are, including anything its commands changed since then."
                : "No files changed since then."
            return "Claude forgets everything after the prompt. \(left)"
        }
        let files = plan.changed == 1 ? "1 file" : "\(plan.changed) files"
        if plan.checkpoint != nil {
            return "\(files) changed since then. lpm puts every file back as it was before the prompt, what commands changed included, and Claude forgets everything after it."
        }
        let them = plan.changed == 1 ? "it" : "them"
        let restored = "\(files) changed since then. Claude restores \(them) from its checkpoints, and forgets everything after the prompt."
        return plan.ran ? "\(restored) Anything its commands changed stays as it is." : restored
    }

    private var asking: Binding<Bool> {
        Binding(get: { plan != nil }, set: { if !$0 { plan = nil } })
    }

    private var failed: Binding<Bool> {
        Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })
    }

    private func run(_ plan: ConversationRewind.Plan, code: Bool) {
        Task {
            guard let prompt = await whole(plan) else {
                Haptics.warning()
                failure = "The whole prompt couldn't be read, so nothing was rewound. Try again in a moment."
                return
            }
            let error = await rewind(plan, code)
            if let error {
                Haptics.warning()
                failure = error
            } else {
                Haptics.tap()
                onCompose(prompt)
            }
        }
    }

    /// All the prompt says, read before Claude forgets it.
    private func whole(_ plan: ConversationRewind.Plan) async -> String? {
        let items = model.conversations.list(source.terminal).items
        guard let item = items.first(where: { $0.id == plan.item }) else { return plan.prompt }
        return await model.conversations.readWholePrompt(source, item)
    }
}
