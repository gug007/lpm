import SwiftUI

/// The desktop's Send feedback, on the phone: a chat with the lpm team. The message
/// is written first; lpm then says what it reads as (a kind that follows the text
/// until one is picked) and shows the filled-in GitHub issue or discussion it opens,
/// which says which versions it's about.
struct FeedbackSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var text = ""
    @State private var picked: FeedbackKind?
    @State private var sent = false
    @State private var opened = false
    @FocusState private var focused: Bool

    private static let end = "end"

    private var message: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var kind: FeedbackKind { picked ?? FeedbackDraft.guessKind(text) ?? .suggestion }
    private var title: String { FeedbackDraft.title(text) }
    private var meta: String {
        AppVersions.meta(macVersion: model.macUpdate.version, demo: model.demoMode, noun: model.link.noun)
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        FeedbackTeamHeader()
                            .padding(.bottom, 4)
                        FeedbackBotBubble {
                            VStack(alignment: .leading, spacing: 10) {
                                Text("Hi! What's on your mind? Bugs, ideas and questions all go to GitHub, ready to post. A short lesson might already answer it:")
                                Link(destination: FeedbackLinks.lessons) {
                                    Label("Video Guides", systemImage: "play.rectangle")
                                        .fontWeight(.medium)
                                }
                            }
                        }
                        if sent { reply }
                        Color.clear.frame(height: 1).id(Self.end)
                    }
                    .padding(16)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: sent) { _, _ in scrollToEnd(proxy) }
                .onChange(of: opened) { _, _ in scrollToEnd(proxy) }
            }
            .navigationTitle("Send Feedback")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                if sent || !text.isEmpty {
                    ToolbarItem(placement: .primaryAction) { Button("Start Over", action: startOver) }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if sent {
                    reviewBar
                } else {
                    FeedbackComposerBar(text: $text, focused: $focused) { if !message.isEmpty { sent = true } }
                }
            }
        }
        .onAppear { focused = true }
    }

    @ViewBuilder private var reply: some View {
        Text(message)
            .foregroundStyle(Color(.systemBackground))
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(
                Color(.label),
                in: UnevenRoundedRectangle(topLeadingRadius: 16, bottomLeadingRadius: 16, bottomTrailingRadius: 16, topTrailingRadius: 4)
            )
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.leading, 40)
        FeedbackBotBubble { replyLine }
        FeedbackIssueCard(
            kind: kind,
            title: title,
            meta: meta,
            pick: {
                picked = $0
                opened = false
            },
            submit: submit
        )
        FeedbackBotBubble { FeedbackShareReply() }
        if opened {
            FeedbackBotBubble {
                Label {
                    Text("It's open on GitHub in your browser. Thank you!")
                } icon: {
                    Image(systemName: "checkmark").fontWeight(.bold).foregroundStyle(FeedbackTeamHeader.green)
                }
            }
        }
    }

    private var replyLine: Text {
        let guessed = picked == nil
        switch kind {
        case .bug:
            let promise = Text("Most bugs are fixed within a day.").bold().foregroundStyle(FeedbackTeamHeader.greenText)
            return Text("\(guessed ? "Sounds like a bug." : "A bug, then.") \(promise) Here's the issue it opens:")
        case .suggestion:
            return Text("\(guessed ? "Sounds like an idea." : "An idea, then.") It starts a GitHub discussion where others can upvote it:")
        case .question:
            return Text("\(guessed ? "Sounds like a question." : "A question, then.") It starts a Q&A discussion anyone can answer:")
        }
    }

    private var reviewBar: some View {
        HStack(spacing: 12) {
            Button {
                sent = false
                opened = false
                focused = true
            } label: {
                Label("Edit Message", systemImage: "pencil")
            }
            .buttonStyle(.bordered)
            Text(kind.hint)
                .font(.caption)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .multilineTextAlignment(.trailing)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(.bar)
    }

    private func scrollToEnd(_ proxy: ScrollViewProxy) {
        withAnimation { proxy.scrollTo(Self.end, anchor: .bottom) }
    }

    private func startOver() {
        text = ""
        picked = nil
        sent = false
        opened = false
        focused = true
    }

    private func submit() {
        let body = message + "\n\n---\n" + meta
        guard let url = FeedbackDraft.url(kind: kind, title: title, body: body) else { return }
        openURL(url)
        opened = true
    }
}
