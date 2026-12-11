import SwiftUI

/// One reply to read, or listen to, without opening its tab. Reading changes
/// nothing: Mark as Read, or opening the tab, is what makes it read.
struct ReplyScreen: View {
    @Environment(AppModel.self) private var model
    let project: String
    let terminal: String
    /// The reply being read, which its agent may have gone on from.
    @State private var kept: AgentReply?

    var body: some View {
        let shown = model.replyShown(project: project, terminal: terminal, kept: kept)
        Group {
            switch shown {
            case .reply(let reply, let since):
                content(reply, since: since)
                    .safeAreaInset(edge: .top, spacing: 0) {
                        ReplySinceBar(agent: providerMeta(reply.row.provider).short, since: since) { kept = $0 }
                    }
                    .animation(.default, value: since)
            case .waiting(let reply):
                waiting(reply)
            case .gone:
                ContentUnavailableView {
                    Label("Reply Gone", systemImage: "tray")
                } description: {
                    Text("Its agent was archived, or its tab was closed.")
                }
            }
        }
        .onChange(of: shown, initial: true) { _, shown in
            if case .reply(let reply, _) = shown { kept = reply }
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Reply")
        .navigationBarTitleDisplayMode(.inline)
        .modifier(SpeechBarInset(store: model.speech, background: Color(.systemGroupedBackground)))
    }

    private func waiting(_ reply: AgentReply) -> some View {
        let agent = providerMeta(reply.row.provider).short
        let asks = reply.row.state == .needsYou
        return ContentUnavailableView {
            Label(asks ? "\(agent) Has a Question" : "\(agent) Is Working", systemImage: asks ? "questionmark.bubble" : "ellipsis")
        } description: {
            Text(asks ? "Open the tab to answer it." : "Its reply shows here when it's done.")
        } actions: {
            NavigationLink("Open Tab", value: NotificationRoute.terminal(project: reply.project, id: reply.terminal))
                .buttonStyle(.bordered)
        }
    }

    private func content(_ reply: AgentReply, since: ReplyShown.Since) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                stateChip(reply)
                Text(reply.row.title)
                    .font(.title2.bold())
                    .padding(.top, 10)
                TimelineView(.everyMinute) { context in
                    Text("\(reply.projectTitle) · \(reply.row.provider) · \(reply.ago(now: context.date))")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .padding(.top, 4)
                if let text = reply.text {
                    ReplyAnswer(id: "reply:" + reply.id, title: reply.row.title, subtitle: reply.projectTitle, text: text)
                        .padding(.top, 14)
                    ReplyMedia(project: reply.project, terminal: reply.terminal, text: text)
                } else {
                    Text("This reply isn't on your \(ThisDevice.noun) yet. Open the tab to read it.")
                        .foregroundStyle(.secondary)
                        .padding(.top, 16)
                }
                if since == .nothing {
                    ReplyReadControl(reply: reply)
                        .padding(.top, 24)
                }
                openTab(reply, unread: since == .nothing && reply.unread)
                    .padding(.top, since == .nothing ? 10 : 24)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
        }
    }

    private func stateChip(_ reply: AgentReply) -> some View {
        let tint = reply.unread ? reply.row.state.tint : Color.secondary
        let took = reply.row.state == .done ? reply.row.elapsed(now: Int(Date().timeIntervalSince1970 * 1000)) : nil
        return Label(took.map { "Done in \($0)" } ?? reply.row.state.label,
                     systemImage: reply.row.state == .error ? "exclamationmark.triangle.fill" : "checkmark")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(tint)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .frame(minHeight: 26)
            .background(tint.opacity(0.18), in: Capsule())
    }

    private func openTab(_ reply: AgentReply, unread: Bool) -> some View {
        NavigationLink(value: NotificationRoute.terminal(project: reply.project, id: reply.terminal)) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 1) {
                    Text("Open Tab in \(reply.projectTitle)")
                        .font(.body.weight(.semibold))
                    if unread {
                        Text("Opening the tab marks it read too")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(minHeight: 52)
            .background(Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

/// The answer, with Listen above it and the part being read marked as it's read.
/// Its own view so the Markdown is parsed again only when the text or the reading
/// changes.
private struct ReplyAnswer: View {
    @Environment(AppModel.self) private var model
    let id: String
    let title: String
    let subtitle: String
    let text: String

    private func read() {
        model.speech.toggle(id: id, title: title, subtitle: subtitle, markdown: text)
    }

    var body: some View {
        let reading = model.speech.isReading(id)
        VStack(alignment: .leading, spacing: 16) {
            if reading {
                SpeechReadingPill(action: read)
            } else {
                Button(action: read) {
                    Label("Listen", systemImage: "speaker.wave.2.fill")
                        .font(.subheadline.weight(.semibold))
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
            }
            MarkdownText(text, speakingBlock: reading ? model.speech.speakingBlock : nil,
                         follow: reading ? model.speech.follow.token : nil,
                         onTapRead: reading ? { model.speech.jump(block: $0, offset: 0) } : nil,
                         labels: true)
        }
    }
}
