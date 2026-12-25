import SwiftUI

/// Under the commit message: "Generate message", its spinner while the Mac writes
/// one, or — while the message is the one it drafted — "Drafted from the diff" with
/// a small Regenerate. When that took the place of a typed message, it says so instead
/// and puts it back.
struct CommitDraftRow: View {
    let generating: Bool
    let drafted: Bool
    let canGenerate: Bool
    /// Who wrote it after a Claude limit ("Written on Personal"), in place of
    /// "Drafted from the diff".
    var note: String? = nil
    /// Puts back the message the Mac's took the place of; nil when it took none.
    var putBack: (() -> Void)? = nil
    let generate: () -> Void

    var body: some View {
        if drafted && !generating {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "sparkles").foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 6) {
                    Text(putBack == nil ? note ?? "Drafted from the diff" : "AI replaced the message you typed")
                        .foregroundStyle(.secondary)
                    if let putBack {
                        Button("Put mine back", action: putBack)
                            .fontWeight(.semibold)
                            .buttonStyle(.borderless)
                    }
                }
                Spacer(minLength: 8)
                Button("Regenerate", action: generate)
                    .fontWeight(.semibold)
                    .buttonStyle(.borderless)
                    .disabled(!canGenerate)
            }
            .font(.subheadline)
        } else {
            Button(action: generate) {
                HStack(spacing: 8) {
                    if generating {
                        ProgressView().controlSize(.small)
                    } else {
                        Image(systemName: "sparkles")
                    }
                    Text(generating ? "Generating…" : "Generate message")
                }
            }
            .disabled(generating || !canGenerate)
        }
    }
}
