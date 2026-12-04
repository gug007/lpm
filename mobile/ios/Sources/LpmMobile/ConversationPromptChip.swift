import SwiftUI

extension PromptChip.Hue {
    /// The desktop's chip colours (globals.css), lighter on a dark screen to read.
    var color: Color {
        let (r, g, b): (CGFloat, CGFloat, CGFloat) = switch self {
        case .place: (0x4f, 0x46, 0xe5)
        case .git: (0xea, 0x58, 0x0c)
        case .output: (0x0d, 0x94, 0x88)
        case .sky: (0x02, 0x84, 0xc7)
        }
        return Color(UIColor { traits in
            let lift: CGFloat = traits.userInterfaceStyle == .dark ? 0.45 : 0
            func mix(_ c: CGFloat) -> CGFloat { (c / 255) * (1 - lift) + lift }
            return UIColor(red: mix(r), green: mix(g), blue: mix(b), alpha: 1)
        })
    }
}

/// A captured block in a sent prompt, folded back into the chip the composer drew;
/// tapped, it shows what went to the agent.
struct ConversationPromptChip: View {
    let chip: PromptChip
    @State private var open = false

    var body: some View {
        let hue = chip.hue.color
        Button { open = true } label: {
            HStack(spacing: 6) {
                Image(systemName: chip.symbol)
                    .font(.caption2.weight(.semibold))
                    .frame(width: 18, height: 18)
                    .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 5, style: .continuous))
                Text(chip.label).fontWeight(.medium).lineLimit(1)
                if let detail = chip.detail, !detail.isEmpty {
                    Text(detail).opacity(0.7).lineLimit(1)
                }
            }
            .font(.footnote)
            .foregroundStyle(hue)
            .padding(.leading, 3)
            .padding(.trailing, 9)
            .padding(.vertical, 3)
            .background(hue.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(chip.noun) \(chip.label)")
        .sheet(isPresented: $open) { ConversationPromptChipCard(chip: chip) }
    }
}

/// What a chip in a sent prompt stood for, to read rather than change.
struct ConversationPromptChipCard: View {
    let chip: PromptChip
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                Text(chip.sent)
                    .font(.system(.footnote, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
            }
            .navigationTitle(chip.detail.map { "\(chip.label) · \($0)" } ?? chip.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button { UIPasteboard.general.string = chip.sent } label: { Label("Copy", systemImage: "doc.on.doc") }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
