import SwiftUI

/// How much of a file goes in the commit.
enum CommitTick {
    case all, some, none

    var symbol: String {
        switch self {
        case .all: "checkmark.circle.fill"
        case .some: "minus.circle.fill"
        case .none: "circle"
        }
    }
}

struct CommitCheckmark: View {
    let mark: CommitTick

    var body: some View {
        Image(systemName: mark.symbol)
            .font(.system(size: 22))
            .foregroundStyle(mark == .none ? Color.secondary : Color.accentColor)
    }
}
