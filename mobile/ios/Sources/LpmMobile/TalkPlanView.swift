import SwiftUI

/// The plan the Mac made of the sentence, a step a row, each open to a change
/// before Approve sends it back.
struct TalkPlanView: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("Run this plan?")
                    .font(.title3.weight(.bold))
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text(plan.stepCount)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Group {
                switch plan.kind {
                case .agent: TalkAgentRows(plan: plan)
                case .send: TalkSendRows(plan: plan)
                case .steps: TalkStepRows(plan: plan)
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

/// A plan's prompt: shown, or a field while Edit is on.
struct TalkPromptRow: View {
    @Environment(AppModel.self) private var model
    let prompt: String

    @State private var editing = false
    @FocusState private var focused: Bool

    var body: some View {
        TalkPlanRow(icon: "paperplane", title: "Send", connects: false) {
            if editing {
                TextField("Prompt", text: Binding(get: { prompt }, set: { model.talk.plan?.prompt = $0 }),
                          axis: .vertical)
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
