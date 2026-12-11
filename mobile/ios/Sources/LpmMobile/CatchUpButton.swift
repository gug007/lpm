import SwiftUI

/// At the top of Messages: listen to every unread reply, one after another.
struct CatchUpButton: View {
    let count: Int
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: "headphones")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.white)
                    .frame(width: 36, height: 36)
                    .background(Color.accentColor, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text("Catch up")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(.primary)
                    Text(count == 1 ? "Listen to 1 unread reply" : "Listen to \(count) unread replies")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                Image(systemName: "play.fill")
                    .font(.footnote)
                    .foregroundStyle(.tint)
            }
            .padding(.vertical, 2)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}
