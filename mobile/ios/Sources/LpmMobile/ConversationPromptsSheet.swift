import SwiftUI

/// The chat's loaded prompts in their order, a line each, opened at the one being read;
/// a tap goes to it. The desktop's ConversationPromptsMenu.
struct ConversationPromptsSheet: View {
    @Environment(\.dismiss) private var dismiss
    let prompts: [ConversationPromptLine.Prompt]
    /// The row of the prompt on the line.
    let reading: String?
    let onGo: (String) -> Void
    @State private var query = ""

    /// More prompts than this get a field to filter them.
    static let unfiltered = 10

    var body: some View {
        let filters = prompts.count > Self.unfiltered
        let shown = filters ? ConversationPromptLine.having(query, in: prompts) : prompts
        NavigationStack {
            ScrollViewReader { scroll in
                List(shown, id: \.row) { prompt in
                    row(prompt)
                        .id(prompt.row)
                        .listRowBackground(prompt.row == reading ? Color.primary.opacity(0.09) : Color.clear)
                }
                .listStyle(.plain)
                .onAppear { if let reading { scroll.scrollTo(reading, anchor: .center) } }
            }
            .overlay {
                if shown.isEmpty {
                    ContentUnavailableView("No Matches", systemImage: "magnifyingglass",
                                           description: Text("No prompt here matches."))
                }
            }
            .modifier(OptionalSearchField(shown: filters, query: $query, prompt: "Filter Prompts"))
            .navigationTitle("Your Prompts")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private func row(_ prompt: ConversationPromptLine.Prompt) -> some View {
        Button {
            Haptics.tap()
            dismiss()
            onGo(prompt.row)
        } label: {
            HStack(spacing: 8) {
                if VideoRequest.read(prompt.text) != nil {
                    Image(systemName: "video")
                        .imageScale(.small)
                        .foregroundStyle(AgentPause.tint)
                        .accessibilityLabel("Video")
                }
                Text(ConversationPinnedPrompt.said(prompt.text))
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let at = prompt.at {
                    Text(conversationWhen(at))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                        .fixedSize()
                }
            }
            .font(.subheadline)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(prompt.row == reading ? .isSelected : [])
    }
}
