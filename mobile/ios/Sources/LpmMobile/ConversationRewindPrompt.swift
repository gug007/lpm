import SwiftUI

/// Asks before going back to before a prompt, saying what that undoes, then has
/// Claude Code rewind and puts the prompt back in the composer, its pictures too:
/// the desktop's ConversationRewind.tsx.
struct ConversationRewindPrompt: ViewModifier {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    @Binding var plan: ConversationRewind.Plan?
    /// Claude is going back, from here or from the composer's edit of a prompt.
    let busy: Bool
    let rewind: (ConversationRewind.Plan, Bool) async -> String?
    @State private var failure: String?

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Rewind to before this prompt?", isPresented: asking, titleVisibility: .visible,
                                presenting: plan) { plan in
                if plan.count > 0 {
                    Button("Code and Chat", role: plan.files?.whole == true ? .destructive : nil) {
                        run(plan, code: true)
                    }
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
        if let files = plan.files { return message(files) }
        guard plan.changed > 0 else {
            let left = plan.ran
                ? "Files stay as they are, including anything its commands changed since then."
                : "No files changed since then."
            return "Claude forgets everything after the prompt. \(left)"
        }
        let files = conversationCount(plan.changed, "file", "files")
        let them = plan.changed == 1 ? "it" : "them"
        let restored = "\(files) changed since then. Claude restores \(them) from its checkpoints, and forgets everything after the prompt."
        return plan.ran ? "\(restored) Anything its commands changed stays as it is." : restored
    }

    private static func message(_ files: ConversationRewind.Files) -> String {
        guard files.count > 0 else {
            return "Claude forgets everything after the prompt. The files are already back to how they were before it."
        }
        let changed = conversationCount(files.count, "file", "files")
        let them = files.count == 1 ? "it back as it was" : "them back as they were"
        let back = files.whole
            ? "every file back as it was before the prompt, changes made outside this chat included"
            : "\(them) before the prompt, what commands changed included"
        let text = "\(changed) changed since then. lpm puts \(back), and Claude forgets everything after it."
        guard files.others else { return text }
        return "\(text) Another agent has worked in this folder since. \(files.whole ? "Its changes go too." : "Its changes stay.")"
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
                model.promptBack(prompt, plan, source)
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
