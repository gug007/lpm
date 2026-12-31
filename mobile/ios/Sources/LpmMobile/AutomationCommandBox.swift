import SwiftUI

/// What a command printed, in fixed-width letters with its spaces and lines kept.
struct AutomationCommandBox: View {
    let text: String

    var body: some View {
        WrappedLogText(text: text)
            .padding(12)
            .background(Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Color(.separator)))
    }
}

/// What a finished command printed, to read as it was and copy as it's shown.
struct AutomationCommandOutput: View {
    let raw: String

    var body: some View {
        if let text = automationCommandLog(raw) {
            VStack(alignment: .leading, spacing: 8) {
                AutomationCommandBox(text: text)
                CopyIconButton(text: text, label: "Copy output", size: CGSize(width: 30, height: 28),
                               alignment: .leading, font: .system(size: 14), copiedTint: .accentColor)
            }
        }
    }
}
