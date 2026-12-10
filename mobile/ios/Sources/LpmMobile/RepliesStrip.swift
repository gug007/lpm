import SwiftUI

/// Above the projects: the replies not read yet, a card each and newest first, to
/// read without opening a project. Gone once everything's read; Messages keeps
/// them all.
struct RepliesStrip: View {
    let replies: [AgentReply]
    let now: Int

    var body: some View {
        Section {
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 10) {
                    ForEach(replies) { reply in
                        RouteLink(reply.route) {
                            ReplyCard(reply: reply, now: now)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 2)
            }
            .listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
        } header: {
            HStack(alignment: .firstTextBaseline) {
                Text("Replies")
                    .font(.title3.bold())
                    .foregroundStyle(Color(.label))
                Spacer()
                RouteLink(.messages) {
                    HStack(spacing: 3) {
                        Text("See All")
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                    }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.accentColor)
                }
                .buttonStyle(.borderless)
            }
            .textCase(nil)
        }
    }
}
