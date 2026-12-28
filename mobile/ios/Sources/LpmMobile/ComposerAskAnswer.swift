import SwiftUI

/// A terminal's message box writing the answer to a question's text box
/// (AskAnswer.swift): while it's on screen the card can hand it one, it starts from
/// what the box already holds, and the answer ends when the question leaves the
/// screen or the message box goes. The desktop's useComposerAskAnswer.
struct ComposerAskAnswerWatch: ViewModifier {
    @Environment(AppModel.self) private var model
    let store: ComposerStore
    /// What's written for the question, asked as its card sends it.
    let words: () -> BoxedWords
    @Binding var toast: ComposerToast?

    func body(content: Content) -> some View {
        let answers = model.agentDialogs.answers
        let terminal = store.termId
        let target = answers.targets[terminal]
        let stale = target.map { !model.stillAsks($0, in: store.project) } ?? false
        let past = answers.choices[terminal].map {
            !$0.asks(model.asked(terminal: terminal, project: store.project)?.read)
        } ?? false
        content
            .onAppear {
                answers.composerAppeared(terminal)
                answers.boxed[terminal] = words
            }
            .onDisappear { answers.composerGone(terminal) }
            .onChange(of: target?.box) { _, _ in
                let tabs = store.tabs
                guard let new = target,
                      let held = new.prefill(draft: tabs.map(\.text).joined(),
                                             attachments: tabs.reduce(0) { $0 + $1.attachments.count }) else { return }
                store.text = held
            }
            .onChange(of: stale, initial: true) { _, stale in
                if stale { answers.clear(terminal) }
            }
            .onChange(of: past, initial: true) { _, past in
                if past { answers.putOff(terminal) }
            }
            .onChange(of: store.notice, initial: true) { _, notice in
                guard let notice else { return }
                store.notice = nil
                toast = notice
            }
    }
}
