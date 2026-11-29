import SwiftUI

/// One thing an action can wait for, with how it stands now.
struct RunAfterOptionRow: View {
    let option: RunAfterOption
    let onPick: () -> Void

    var body: some View {
        Button(action: onPick) {
            HStack(spacing: 10) {
                icon
                    .frame(width: 22)
                Text(option.label)
                    .foregroundStyle(option.disabled ? Color.secondary : Color.primary)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                Text(option.now)
                    .font(.footnote)
                    .foregroundStyle(Color.secondary)
            }
        }
        .disabled(option.disabled)
    }

    @ViewBuilder
    private var icon: some View {
        switch option.on {
        case "ciPassed":
            CiStateIcon(state: option.disabled ? .pass : option.now.hasSuffix("failed") ? .fail : .pending)
        case "agentFinished":
            Image(systemName: "sparkle").foregroundStyle(Color.secondary)
        default:
            Image(systemName: "bolt").foregroundStyle(Color.secondary)
        }
    }
}
