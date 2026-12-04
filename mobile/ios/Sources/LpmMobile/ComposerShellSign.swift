import SwiftUI

/// The agents whose prompt runs a message that starts with "!" as a shell
/// command, and say so while it is typed: Claude Code and Codex ("shell mode"),
/// Gemini CLI and OpenCode ("Shell") — the desktop's composerShell.ts.
enum ComposerShell {
    private static let agents: Set<String> = ["claude", "codex", "gemini", "opencode"]
    private static let tint = ActionTint("pink")
    static let accent = tint?.accent ?? .pink
    static let text = tint?.text ?? .pink

    /// Whether `agent`, at its prompt, runs `text` sent as it stands as a shell command.
    static func runsAsShell(agent: String, text: String) -> Bool {
        agents.contains(agent) && text.hasPrefix("!")
    }
}

/// Over a message that starts with "!", what the agent will do with it: run it
/// as a shell command, as its own prompt says once the "!" is typed — the
/// desktop's ComposerShellSign.
struct ComposerShellSign: View {
    /// The room it takes at the end of the message field.
    static let width: CGFloat = 118

    var body: some View {
        HStack(spacing: 4) {
            Text("!").accessibilityHidden(true)
            Text("Shell command")
        }
        .font(.system(size: 12, weight: .semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .foregroundStyle(ComposerShell.text)
        .padding(.horizontal, 10)
        .frame(width: Self.width, height: 24)
        .background(ComposerShell.accent.opacity(0.14), in: Capsule())
        .overlay(Capsule().strokeBorder(ComposerShell.accent.opacity(0.45), lineWidth: 1))
        .allowsHitTesting(false)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Runs as a shell command")
    }
}

extension View {
    /// The pink border and faint glow around a message the agent runs as a shell command.
    func shellRing(_ on: Bool, cornerRadius: CGFloat) -> some View {
        overlay {
            if on {
                ZStack {
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .strokeBorder(ComposerShell.accent, lineWidth: 1)
                    RoundedRectangle(cornerRadius: cornerRadius + 1.5, style: .continuous)
                        .stroke(ComposerShell.accent.opacity(0.16), lineWidth: 3)
                        .padding(-1.5)
                }
                .allowsHitTesting(false)
            }
        }
    }
}
