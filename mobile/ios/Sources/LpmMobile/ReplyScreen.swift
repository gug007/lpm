import SwiftUI

/// One reply to read, or listen to, without opening its tab. Reading changes
/// nothing: Mark as Read, or opening the tab, is what makes it read.
struct ReplyScreen: View {
    @Environment(AppModel.self) private var model
    let project: String
    let terminal: String

    var body: some View {
        Group {
            if let reply = model.agentReply(project: project, terminal: terminal) {
                content(reply)
            } else {
                ContentUnavailableView {
                    Label("Reply Gone", systemImage: "tray")
                } description: {
                    Text("Its agent was archived, or its tab was closed.")
                }
            }
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Reply")
        .navigationBarTitleDisplayMode(.inline)
        .modifier(SpeechBarInset(store: model.speech, background: Color(.systemGroupedBackground)))
    }

    private func content(_ reply: AgentReply) -> some View {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                stateChip(reply, now: now)
                Text(reply.row.title)
                    .font(.title2.bold())
                    .padding(.top, 10)
                Text("\(reply.project) · \(reply.row.provider) · \(AgentReply.ago(now - reply.at))")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.top, 4)
                if let text = reply.text {
                    listen(reply, text: text)
                        .padding(.top, 14)
                    MarkdownText(text, labels: true)
                        .padding(.top, 16)
                } else {
                    Text("This reply isn't on your \(ThisDevice.noun) yet. Open the tab to read it.")
                        .foregroundStyle(.secondary)
                        .padding(.top, 16)
                }
                ReplyReadControl(reply: reply)
                    .padding(.top, 24)
                openTab(reply)
                    .padding(.top, 10)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
        }
    }

    private func stateChip(_ reply: AgentReply, now: Int) -> some View {
        let tint = reply.unread ? reply.row.state.tint : Color.secondary
        let took = reply.row.state == .done ? reply.row.elapsed(now: now) : nil
        return Label(took.map { "Done in \($0)" } ?? reply.row.state.label,
                     systemImage: reply.row.state == .error ? "exclamationmark.triangle.fill" : "checkmark")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(tint)
            .padding(.horizontal, 10)
            .frame(height: 26)
            .background(tint.opacity(0.18), in: Capsule())
    }

    private func listen(_ reply: AgentReply, text: String) -> some View {
        let id = "reply:" + reply.id
        let reading = model.speech.isReading(id)
        return Button {
            model.speech.toggle(id: id, title: reply.row.title, subtitle: reply.project, markdown: text)
        } label: {
            Label(reading ? "Stop" : "Listen", systemImage: reading ? "stop.fill" : "speaker.wave.2.fill")
                .font(.subheadline.weight(.semibold))
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.capsule)
    }

    private func openTab(_ reply: AgentReply) -> some View {
        NavigationLink(value: NotificationRoute.terminal(project: reply.project, id: reply.terminal)) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 1) {
                    Text("Open Tab in \(reply.project)")
                        .font(.body.weight(.semibold))
                    if reply.unread {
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
            .padding(.horizontal, 16)
            .frame(minHeight: 52)
            .background(Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}
