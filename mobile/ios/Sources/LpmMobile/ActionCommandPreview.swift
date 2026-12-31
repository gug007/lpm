import SwiftUI

/// What an action's form runs, filled in as its questions are answered (the
/// desktop's CommandPreview).
struct ActionCommandPreview: View {
    let parts: [ActionCommand.Part]

    var body: some View {
        parts.reduce(Text("")) { text, part in
            text + Text(part.text).foregroundStyle(color(part.from))
        }
        .font(.system(.footnote, design: .monospaced))
        .textSelection(.enabled)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private static let answer = Color(UIColor {
        $0.userInterfaceStyle == .dark ? UIColor(red: 0x22 / 255, green: 0xD3 / 255, blue: 0xEE / 255, alpha: 1)
            : UIColor(red: 0x15 / 255, green: 0x5E / 255, blue: 0x75 / 255, alpha: 1)
    })

    private func color(_ from: ActionCommand.Part.From) -> Color {
        switch from {
        case .command: return .primary
        case .answer: return Self.answer
        case .question: return .secondary
        }
    }
}
