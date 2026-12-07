import SwiftUI

/// /rewind sent from the chat: Claude's list of prompts to go back to, newest
/// first, here rather than in the terminal under the chat. The desktop's
/// ConversationRewindPicker.tsx.
struct ConversationRewindPicker: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let source: AnswerSource
    let onPick: (ConversationItem) -> Void
    @State private var query = ""

    private var list: ConversationList { model.conversations.list(source.terminal) }

    private var choices: [ConversationRewind.Choice] {
        let all = ConversationRewind.choices(list.items)
        let words = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return words.isEmpty ? all : all.filter { ($0.item.prompt ?? "").lowercased().contains(words) }
    }

    var body: some View {
        let choices = choices
        NavigationStack {
            List {
                Section {
                    ForEach(choices) { choice in
                        Button {
                            Haptics.tap()
                            onPick(choice.item)
                        } label: {
                            row(choice)
                        }
                        .tint(.primary)
                    }
                } footer: {
                    Text("Claude forgets what came after the prompt you pick.")
                }
                if list.more {
                    Section {
                        Button(list.loadingEarlier ? "Loading…" : "Show Earlier Prompts") {
                            Task { await model.conversations.loadEarlier(source) }
                        }
                        .disabled(list.loadingEarlier)
                    }
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle("Rewind")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Search prompts")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
            .overlay {
                if choices.isEmpty {
                    ContentUnavailableView(query.isEmpty ? "No Prompts Yet" : "No Matches",
                                           systemImage: "clock.arrow.circlepath",
                                           description: Text(query.isEmpty ? "There's no prompt to go back to yet."
                                                                           : "No prompt here matches."))
                }
            }
        }
    }

    private func row(_ choice: ConversationRewind.Choice) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(ConversationRewind.firstLine(choice.item.prompt ?? ""))
                .lineLimit(2)
            Text(Self.detail(choice))
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 2)
    }

    static func detail(_ choice: ConversationRewind.Choice) -> String {
        let files = choice.changed == 0 ? "No code changes since"
            : choice.changed == 1 ? "1 file changed since" : "\(choice.changed) files changed since"
        guard let at = choice.item.at else { return files }
        return "\(relativeAgo(Int(at.timeIntervalSince1970))) · \(files)"
    }
}
