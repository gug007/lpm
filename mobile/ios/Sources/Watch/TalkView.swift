import SwiftUI
import WatchKit

/// Talk on the Watch: say what should happen, see the plan the Mac made of it,
/// and Start it. Nothing runs before Start, and Start runs exactly what's shown.
struct TalkView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var plan: WatchPlan?
    @State private var busy = false
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if let plan {
                    TalkPlanCard(plan: plan)
                    Button("Start") { run(plan) }
                        .tint(.green)
                        .disabled(!plan.canRun || busy)
                    Button("Say it differently") {
                        self.plan = nil
                        problem = nil
                    }
                    .disabled(busy)
                } else {
                    TextField("What should happen?", text: $text)
                        .onSubmit(makePlan)
                        .disabled(busy)
                }
                if busy {
                    ProgressView(plan == nil ? "Planning…" : "Starting…")
                }
                if let problem {
                    Text(problem)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
            }
        }
        .navigationTitle("Talk")
    }

    private func makePlan() {
        let sentence = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !sentence.isEmpty, !busy else { return }
        busy = true
        problem = nil
        Task {
            let reply = await phone.plan(sentence)
            busy = false
            if let planned = reply.plan {
                plan = planned
            } else {
                problem = reply.error ?? "The Mac couldn't do it."
                WKInterfaceDevice.current().play(.failure)
            }
        }
    }

    private func run(_ plan: WatchPlan) {
        busy = true
        problem = nil
        Task {
            let reply = await phone.run(plan)
            busy = false
            if let error = reply.error {
                problem = error
                WKInterfaceDevice.current().play(.failure)
            } else {
                WKInterfaceDevice.current().play(.success)
                dismiss()
            }
        }
    }
}
