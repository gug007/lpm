import SwiftUI

/// The plan the Mac made of the sentence, a step a row, each open to a change
/// before Approve sends it back. Where the Mac takes changes said, the sentence
/// offers one, and the subtitle says what the last one did.
struct TalkPlanView: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(plan.title)
                        .font(.title3.weight(.bold))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text(plan.stepCount)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                if !talk.changed.isEmpty {
                    Text(talk.changed)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            TalkHeard(offersChange: talk.changeOffered && !talk.running)
            Group {
                if plan.kind == .parts {
                    TalkPartRows(plan: plan)
                } else {
                    TalkPlanRows(plan: plan, part: nil, candidates: talk.candidates)
                }
            }
            .disabled(talk.running)
            VStack(spacing: 4) {
                if let error = talk.runError {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Text(talk.footnote)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.bottom, 8)
                TalkSheetButton(plan.later ? "Schedule" : "Approve", prominent: true) { talk.approve() }
                    .disabled(!plan.canRun || talk.running)
                TalkSheetButton("Cancel") { talk.close() }
            }
            .frame(maxWidth: .infinity)
        }
    }
}

/// One plan's rows, for its kind; `part` names a part of a plan of several.
struct TalkPlanRows: View {
    let plan: TalkPlan
    let part: Int?
    let candidates: [String]

    var body: some View {
        switch plan.kind {
        case .agent: TalkAgentRows(plan: plan, part: part, candidates: candidates)
        case .send: TalkSendRows(plan: plan, part: part)
        case .steps: TalkStepRows(plan: plan, part: part)
        case .parts: EmptyView()
        }
    }
}

/// A plan's prompt: shown, or a field while Edit is on.
struct TalkPromptRow: View {
    @Environment(AppModel.self) private var model
    let prompt: String
    let part: Int?

    @State private var editing = false
    @FocusState private var focused: Bool

    var body: some View {
        TalkPlanRow(icon: "paperplane", title: "Send", connects: false) {
            if editing {
                TextField("Prompt", text: Binding(get: { prompt }, set: { text in
                    model.talk.edit(part) { $0.prompt = text }
                }), axis: .vertical)
                    .lineLimit(2...8)
                    .focused($focused)
            } else {
                Text(prompt)
            }
        } change: {
            Button {
                editing.toggle()
                focused = editing
            } label: {
                TalkPlanRowLabel(title: editing ? "Done" : "Edit")
            }
        }
    }
}
