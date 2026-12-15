import SwiftUI

/// How a call went, told by its shape as well as its colour, as on the desktop:
/// a spinner while it runs, then a check, a cross, a turning arrow for a failure a
/// later run of the same step put right, or a dash for one its agent stopped before
/// it came back. On a plain line only what's running or failed has a colour.
struct ConversationMark: View {
    @Environment(\.plainSteps) private var plain

    enum Tone {
        case running, done, failed, retried, stopped

        var word: String {
            switch self {
            case .running: "Running"
            case .done: "Done"
            case .failed: "Failed"
            case .retried: "Retried"
            case .stopped: "Stopped"
            }
        }
    }

    let tone: Tone

    init(tone: Tone) {
        self.tone = tone
    }

    init(state: ConversationTool.State, running: Bool, retried: Bool = false) {
        tone = Self.tone(state: state, running: running, retried: retried)
    }

    static func tone(state: ConversationTool.State, running: Bool, retried: Bool = false) -> Tone {
        if running { return .running }
        switch state {
        case .failed: return retried ? .retried : .failed
        case .done: return .done
        case .running: return .stopped
        }
    }

    var body: some View {
        Group {
            switch tone {
            case .running: ConversationSpinner()
            case .done: symbol("checkmark", plain ? .secondary : .green)
            case .failed: symbol("xmark", .red)
            case .retried: symbol("arrow.counterclockwise", .secondary)
            case .stopped: symbol("minus", .secondary)
            }
        }
        .frame(width: 12, height: 12)
        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 4.5 }
        .accessibilityLabel(tone.word)
    }

    private func symbol(_ name: String, _ color: Color) -> some View {
        Image(systemName: name)
            .font(.system(size: 10, weight: .bold))
            .foregroundStyle(color)
    }
}

/// The desktop's turning arc, held still when motion is reduced.
private struct ConversationSpinner: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(paused: reduceMotion)) { context in
            let turn = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1)
            Circle()
                .trim(from: 0, to: 0.75)
                .stroke(Color.blue, style: StrokeStyle(lineWidth: 1.75, lineCap: .round))
                .padding(1)
                .rotationEffect(.degrees(reduceMotion ? 0 : turn * 360))
        }
    }
}
