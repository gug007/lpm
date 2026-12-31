import SwiftUI
import UIKit

/// "exit 1", or nothing for a check that never ended by itself.
func automationCheckExit(_ entry: AutomationHistoryEntry) -> String {
    entry.verifyExitCode.map { "exit \($0)" } ?? ""
}

/// The failed check, told to the agent whose run it was, in the desktop's words.
func automationCheckPrompt(_ entry: AutomationHistoryEntry) -> String {
    let exit = automationCheckExit(entry)
    let command = entry.verifyCommand.trimmingCharacters(in: .whitespacesAndNewlines)
    let said = entry.verifyOutput.trimmingCharacters(in: .whitespacesAndNewlines)
    var parts = ["The check that runs after you finish failed\(exit.isEmpty ? "" : " (\(exit))")."]
    if !command.isEmpty { parts.append(fencedBlock("It ran", command)) }
    parts.append(said.isEmpty ? "It printed nothing." : fencedBlock("It said", said))
    parts.append(command.isEmpty ? "Fix what it found, then check your work again."
        : "Fix what it found, then run it again to make sure it passes.")
    return parts.joined(separator: "\n\n")
}

/// A fence longer than any run of backticks inside, so the text can't end it.
func fencedBlock(_ heading: String, _ body: String) -> String {
    let longest = body.split(whereSeparator: { $0 != "`" }).map(\.count).max() ?? 0
    let fence = String(repeating: "`", count: max(3, longest + 1))
    return "\(heading):\n\(fence)\n\(body)\n\(fence)"
}

/// Why a finished run's own check failed: the command, how it exited and what it
/// said, with a way to hand it back to the agent whose run it was.
struct AutomationCheckFailure: View {
    let entry: AutomationHistoryEntry
    /// Who `onSend` tells.
    let agent: String
    let sending: Bool
    /// Absent for a run no agent made, and once something followed the check.
    let onSend: (() -> Void)?
    @State private var copied = false

    private var said: String { entry.verifyOutput.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var command: String { entry.verifyCommand.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Label("Check failed", systemImage: "xmark")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.red)
                Spacer(minLength: 0)
                Text(automationCheckExit(entry))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if !command.isEmpty {
                Text(command)
                    .font(.system(.footnote, design: .monospaced))
                    .textSelection(.enabled)
            }
            Text(said.isEmpty ? "It printed nothing." : said)
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(.secondary)
                .textSelection(.enabled)
            if onSend != nil || !said.isEmpty {
                HStack(spacing: 10) {
                    if let onSend {
                        Button("Send to \(agent)") {
                            Haptics.tap()
                            onSend()
                        }
                        .disabled(sending)
                    }
                    if !said.isEmpty {
                        Button(copied ? "Copied" : "Copy") {
                            UIPasteboard.general.string = said
                            Haptics.tap()
                            copied = true
                        }
                    }
                }
                .font(.footnote.weight(.semibold))
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .controlSize(.small)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }
}
