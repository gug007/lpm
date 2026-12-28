import SwiftUI

/// A prompt sent while the Mac wasn't connected. It waits above the composer, as
/// a Start or Stop waits on its project, and goes in once the Mac sends the
/// terminal's screen again; after `lifetime` it stops waiting.
struct WaitingPrompt: Identifiable, Equatable {
    var id = UUID()
    let text: String
    /// The to-do it is, if any, which runs once it goes in.
    var todo: String?
    /// The saved draft it was opened from, if any, which leaves Drafts once it goes in.
    var draft: String?
    var queuedAt = Date()
    var expired = false
    /// It's an agent's, kept on the phone (PromptOutbox.swift).
    var kept = false

    var lifetime: TimeInterval { kept ? KeptPrompt.lifetime : QueuedAction.lifetime }

    init(text: String, todo: String? = nil, draft: String? = nil) {
        self.text = text
        self.todo = todo
        self.draft = draft
    }

    init(_ prompt: KeptPrompt) {
        id = prompt.id
        text = prompt.text
        todo = prompt.todo
        draft = prompt.draft
        queuedAt = prompt.queuedAt
        expired = prompt.failure != nil
        kept = true
    }
}

extension AppModel {
    /// A send that failed only because the link is down or still being checked:
    /// the terminal is still open on the Mac, so the prompt can wait for it.
    func promptCanWait(_ id: String) -> Bool {
        guard !demoMode, endedTerminals[id] == nil else { return false }
        return connection != .ready || client?.isVerifying == true
    }

    /// Counts a sent message that runs one of the agent's commands, for the slash
    /// menu's Most used. An lpm skill is counted when it expands.
    func noteSentCommand(_ text: String, termId: String, project: String) {
        guard let name = LpmCommandRules.parseRun(text)?.name,
              let row = (slashCommands[termId] ?? []).first(where: {
                  $0.name.caseInsensitiveCompare(name) == .orderedSame
              }), !row.isLpm else { return }
        noteCommandUsed(project: project, name: row.name)
    }
}

extension ComposerStore {
    /// How long after the terminal's screen comes back a waiting prompt goes in:
    /// time for the page to apply it, which turns on the running program's
    /// bracketed paste, before the paste lands.
    private static let afterSeed: TimeInterval = 0.5

    func queue(_ text: String, todo: String? = nil, draft: String? = nil) {
        let kept = model?.keptPrompt(text, terminal: termId, project: project, label: label, todo: todo, draft: draft)
        if let kept { model?.outbox.add(kept) }
        let prompt = kept.map(WaitingPrompt.init) ?? WaitingPrompt(text: text, todo: todo, draft: draft)
        waiting.append(prompt)
        armWaitingExpiry(prompt)
    }

    /// The Mac sent the terminal's screen: send what waits, oldest first.
    func screenCameBack() {
        guard waiting.contains(where: { !$0.expired }) else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.afterSeed) { [weak self] in
            self?.sendWaiting()
        }
    }

    /// Take a prompt back into the field, after anything typed there since.
    func editWaiting(_ id: UUID) {
        guard let prompt = waiting.first(where: { $0.id == id }),
              model?.outbox.sending.contains(id) != true else { return }
        waiting.removeAll { $0.id == id }
        if prompt.kept { model?.outbox.remove(id) }
        takeBack(prompt.text, todo: prompt.todo, draft: prompt.draft)
    }

    /// Words back in the field, in a tab of their own when it holds a draft.
    func takeBack(_ words: String, todo: String? = nil, queuedAt: Double? = nil, draft: String? = nil) {
        if !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { newTab() }
        open(words, draft: draft)
        tabs[activeIndex].todo = todo
        tabs[activeIndex].queuedAt = queuedAt
    }

    func retryWaiting(_ id: UUID) {
        guard let index = waiting.firstIndex(where: { $0.id == id }) else { return }
        waiting[index].expired = false
        waiting[index].queuedAt = Date()
        armWaitingExpiry(waiting[index])
        if waiting[index].kept { model?.outbox.retry(id) }
        sendWaiting()
    }

    /// While the link is up but a check or the screen is still on its way, try
    /// again shortly; the link coming back sends the screen again in any case. A question
    /// that came up meanwhile is never answered by them: the Mac's queue holds them for it,
    /// or they go back in the field.
    func sendWaiting() {
        guard let model else { return }
        let asked = model.holdsPrompts(terminal: termId, project: project)
        if asked, waiting.contains(where: { !$0.expired && $0.kept }) { Task { await model.sendKeptPrompts() } }
        while let prompt = waiting.first(where: {
            !$0.expired && !model.leavesToOutbox($0, terminal: termId, project: project)
        }) {
            guard !asked else {
                waiting.removeAll { $0.id == prompt.id }
                if prompt.kept { model.outbox.remove(prompt.id) }
                keepForLater(prompt.text, todo: prompt.todo, draft: prompt.draft)
                continue
            }
            guard model.submit(termId, prompt.text, todo: prompt.todo) else {
                if model.connection == .ready {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.sendWaiting() }
                }
                return
            }
            waiting.removeAll { $0.id == prompt.id }
            if prompt.kept { model.outbox.remove(prompt.id) }
            noteSent(prompt.text, label: label, draft: prompt.draft)
            Haptics.tap()
        }
    }

    /// What a prompt that went out leaves behind: history and the slash menu's Most
    /// used. `label` is the tab's name as it shows now, and `draft` the saved draft it was
    /// opened from.
    func noteSent(_ sent: String, label: String, draft: String? = nil) {
        let text = ConversationAgentsTray.typed(sent)
        if !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            model?.recordHistory(project: project, id: termId, label: label, text: text, draft: draft)
        }
        model?.noteSentCommand(text, termId: termId, project: project)
    }

    private func armWaitingExpiry(_ prompt: WaitingPrompt) {
        DispatchQueue.main.asyncAfter(deadline: .now() + prompt.lifetime) { [weak self] in
            guard let self, let index = self.waiting.firstIndex(where: { $0.id == prompt.id }),
                  Date().timeIntervalSince(self.waiting[index].queuedAt) >= prompt.lifetime - 1 else { return }
            self.waiting[index].expired = true
        }
    }
}

/// The prompts waiting for the Mac, above the composer: each as the bubble it
/// will be, under it the line a waiting Start or Stop shows on its project.
struct WaitingPromptsView: View {
    @ObservedObject var store: ComposerStore

    var body: some View {
        if !store.waiting.isEmpty {
            VStack(alignment: .trailing, spacing: 8) {
                ForEach(store.waiting) { prompt in
                    WaitingPromptRow(prompt: prompt,
                                     onEdit: { store.editWaiting(prompt.id) },
                                     onRetry: { store.retryWaiting(prompt.id) })
                }
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.horizontal, 12)
            .padding(.top, 8)
            .transition(.opacity)
        }
    }
}

private struct WaitingPromptRow: View {
    @Environment(AppModel.self) private var model
    let prompt: WaitingPrompt
    let onEdit: () -> Void
    let onRetry: () -> Void

    private var text: String { ConversationAgentsTray.typed(prompt.text) }
    private var tint: Color { prompt.expired ? .red : .orange }
    private var status: String {
        if prompt.expired { return "Prompt wasn't sent" }
        return prompt.kept ? "Prompt · sends when the \(model.link.noun) is back"
            : "Prompt · waiting for the \(model.link.noun)"
    }

    var body: some View {
        VStack(alignment: .trailing, spacing: 4) {
            Text(text)
                .font(.body)
                .lineLimit(3)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(tint.opacity(0.55), style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                }
                .frame(maxWidth: 320, alignment: .trailing)
                .accessibilityLabel("Waiting prompt: \(text)")
            HStack(spacing: 4) {
                Image(systemName: prompt.expired ? "exclamationmark.circle" : "clock")
                Text(status)
                Text("·")
                if prompt.expired {
                    Button("Try again", action: onRetry)
                        .buttonStyle(.borderless)
                        .fontWeight(.semibold)
                    Text("·")
                }
                Button(prompt.expired ? "Edit" : "Cancel", action: onEdit)
                    .buttonStyle(.borderless)
                    .fontWeight(.semibold)
            }
            .font(.caption)
            .foregroundStyle(tint)
            .tint(tint)
        }
    }
}
