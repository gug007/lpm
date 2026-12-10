import SwiftUI

/// Every reply this Mac's agents left, unread first, each opening to read. Marking
/// one read is the agent's seen state, the same as opening its tab: it goes gray
/// in its project and on the Mac too.
struct MessagesScreen: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let replies = model.agentReplies(now: now)
        let unread = replies.filter(\.unread)
        let read = replies.filter { !$0.unread }
        let marks = model.canArchiveAgents && model.keepFinishedAgents
        List {
            if !unread.isEmpty {
                Section {
                    ForEach(unread) { row($0, now: now) }
                } header: {
                    Text("Unread · \(unread.count)")
                } footer: {
                    if read.isEmpty, marks { footer }
                }
            }
            if !read.isEmpty {
                Section {
                    ForEach(read) { row($0, now: now) }
                } header: {
                    Text("Read")
                } footer: {
                    if marks { footer }
                }
            }
        }
        .overlay {
            if replies.isEmpty {
                ContentUnavailableView {
                    Label("No Replies", systemImage: "bubble.left.and.text.bubble.right")
                } description: {
                    Text("When an agent finishes, what it said shows here.")
                }
            }
        }
        .navigationTitle("Messages")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if marks {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Mark All Read") { model.markRepliesRead(unread) }
                        .disabled(!unread.contains(where: model.canMarkRead))
                }
            }
        }
    }

    private var footer: some View {
        Text("Mark as Read clears it here, in the project and on your \(model.link.noun).")
    }

    private func row(_ reply: AgentReply, now: Int) -> some View {
        NavigationLink(value: reply.route) {
            MessageRow(reply: reply, now: now)
        }
        .swipeActions(edge: .leading, allowsFullSwipe: true) {
            if model.canMarkRead(reply) {
                Button { model.markReplyRead(reply) } label: {
                    Label("Mark as Read", systemImage: "envelope.open")
                }
                .tint(.blue)
            } else if model.canMarkUnread(reply) {
                Button { model.markReplyUnread(reply) } label: {
                    Label("Mark as Unread", systemImage: "envelope.badge")
                }
                .tint(.blue)
            }
        }
        .contextMenu {
            if model.canMarkRead(reply) {
                Button { model.markReplyRead(reply) } label: {
                    Label("Mark as Read", systemImage: "envelope.open")
                }
            } else if model.canMarkUnread(reply) {
                Button { model.markReplyUnread(reply) } label: {
                    Label("Mark as Unread", systemImage: "envelope.badge")
                }
            }
        }
    }
}
