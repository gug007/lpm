import SwiftUI

/// Every reply this Mac's agents left, unread first, each opening to read. Marking
/// one read is the agent's seen state, the same as opening its tab: it goes gray
/// in its project and on the Mac too.
struct MessagesScreen: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let replies = model.agentReplies()
        let unread = replies.filter(\.unread)
        let read = replies.filter { !$0.unread }
        let marks = model.canArchiveAgents && model.keepFinishedAgents
        List {
            if !unread.isEmpty {
                Section {
                    CatchUpButton(count: unread.count) { model.catchUp.start() }
                }
                Section {
                    ForEach(unread, content: row)
                } header: {
                    Text("Unread · \(unread.count)")
                } footer: {
                    if read.isEmpty, marks { footer }
                }
            }
            if !read.isEmpty {
                Section {
                    ForEach(read, content: row)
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
        .modifier(CatchUpPresenter(store: model.catchUp))
        .navigationTitle("Messages")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if marks {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Mark All Read") { model.markRepliesRead(unread) }
                        .disabled(unread.isEmpty)
                }
            }
        }
    }

    private var footer: some View {
        Text("Mark as Read clears it here, in the project and on your \(model.link.noun).")
    }

    private func row(_ reply: AgentReply) -> some View {
        NavigationLink(value: reply.route) {
            MessageRow(reply: reply)
        }
        .swipeActions(edge: .leading, allowsFullSwipe: true) {
            markButton(reply).tint(.blue)
        }
        .contextMenu { markButton(reply) }
    }

    @ViewBuilder
    private func markButton(_ reply: AgentReply) -> some View {
        if model.canMarkAgentSeen(reply.row) {
            Button { model.markAgentSeen(reply.row, project: reply.project) } label: {
                Label("Mark as Read", systemImage: "envelope.open")
            }
        } else if model.canMarkAgentUnread(reply.row) {
            Button { model.markAgentUnread(reply.row, project: reply.project) } label: {
                Label("Mark as Unread", systemImage: "envelope.badge")
            }
        }
    }
}
