import SwiftUI
import UIKit

/// A fenced block of Markdown. One with a language shows it over the code, with
/// Copy and, for a shell block where `run` is given, Run in Terminal; one with no
/// language keeps Copy in its corner. As the desktop's code blocks have them.
struct MarkdownCodeBlock: View {
    let code: String
    let language: String
    /// Code keeps its lines and scrolls sideways; a block of words wraps.
    let wraps: Bool
    var run: ((String) -> Void)?
    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if !language.isEmpty {
                header
                Divider()
            }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .topTrailing) {
            if language.isEmpty { copyButton.padding(4) }
        }
        .background(Color(.secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }

    private var header: some View {
        HStack(spacing: 4) {
            Text(language.uppercased())
                .font(.caption2.weight(.medium))
                .tracking(0.6)
                .foregroundStyle(.secondary)
            Spacer(minLength: 8)
            if let run, ShellCommand.isShell(language) {
                let command = ShellCommand.commands(code)
                if !command.isEmpty {
                    Button("Run in Terminal") {
                        Haptics.tap()
                        run(command)
                    }
                    .font(.caption.weight(.medium))
                    .padding(.horizontal, 6)
                    .frame(minHeight: 28)
                }
            }
            copyButton
        }
        .padding(.leading, 10)
        .padding(.trailing, 4)
    }

    @ViewBuilder
    private var content: some View {
        let text = Text(code)
            .font(.system(.footnote, design: .monospaced))
            .padding(10)
            .padding(.trailing, language.isEmpty ? 26 : 0)
        if wraps {
            text
        } else {
            ScrollView(.horizontal, showsIndicators: false) { text }
        }
    }

    private var copyButton: some View {
        Button {
            UIPasteboard.general.string = code
            Haptics.tap()
            copied = true
        } label: {
            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                .font(.caption.weight(.medium))
                .foregroundStyle(copied ? Color.green : Color.secondary)
                .frame(width: 28, height: 28)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(copied ? "Copied" : "Copy")
    }
}
