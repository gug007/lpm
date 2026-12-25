import SwiftUI

/// Picks the action each copy runs. The row names what really starts: `starts`, the agent
/// standing in for an action that can't take the prompt, else the action.
struct CopyActionRow: View {
    let actions: [Action]
    @Binding var picked: String
    let starts: String?

    var body: some View {
        if let starts {
            Menu {
                picker
            } label: {
                LabeledContent("Action") {
                    HStack(spacing: 4) {
                        Text(starts)
                        Image(systemName: "chevron.up.chevron.down").font(.footnote)
                    }
                }
            }
            .tint(.primary)
        } else {
            picker
        }
    }

    private var picker: some View {
        Picker("Action", selection: $picked) {
            ForEach(actions) { a in
                Text(a.emoji.isEmpty ? a.label : "\(a.emoji) \(a.label)").tag(a.name)
            }
        }
    }
}
