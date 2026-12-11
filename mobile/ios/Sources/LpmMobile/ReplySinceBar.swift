import SwiftUI

/// Over a reply its agent has gone on from: what the agent is at now, or its next
/// reply, which shows once the reader asks for it.
struct ReplySinceBar: View {
    let agent: String
    let since: ReplyShown.Since
    let onShow: (AgentReply) -> Void

    var body: some View {
        if let said {
            HStack(spacing: 10) {
                Text(said)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if case .newer(let reply) = since {
                    Button("Show") { onShow(reply) }
                        .font(.footnote.weight(.semibold))
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 8)
            .background(.bar)
        }
    }

    private var said: String? {
        switch since {
        case .nothing: return nil
        case .working: return "\(agent) is working on something new."
        case .asked: return "\(agent) has a question for you now."
        case .newer: return "\(agent) has a new reply."
        }
    }
}
