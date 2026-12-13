import SwiftUI
import WatchKit

/// Talk on the Watch: say what should happen, or tap one of your recent
/// sentences, see the plan the Mac made of it, choose what it lacks, and
/// approve it. Nothing runs before that, and it runs exactly what's shown. A
/// question ("is the agent done?") comes back answered.
struct TalkView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var said = ""
    @State private var plan: WatchPlan?
    @State private var answer: WatchAnswer?
    @State private var busy = false
    @State private var problem: String?
    @State private var picking = false
    @State private var recents = WatchRecents.talks

    var body: some View {
        ScrollViewReader { scroller in
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if let answer {
                        TalkAnswerCard(answer: answer)
                        Button("Done") { dismiss() }
                    } else if let plan {
                        TalkPlanCard(plan: plan) { picking = true }
                            .disabled(busy)
                        Button(plan.button) { run(plan) }
                            .tint(.green)
                            .disabled(!plan.canRun || busy)
                        Button("Say it differently") {
                            self.plan = nil
                            problem = nil
                        }
                        .disabled(busy)
                    } else {
                        TextField("What should happen?", text: $text)
                            .onSubmit { makePlan(text) }
                            .disabled(busy)
                        if !recents.isEmpty {
                            Text("Recent")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(.secondary)
                            ForEach(recents, id: \.text) { recent in
                                Button {
                                    makePlan(recent.text)
                                } label: {
                                    Label(recent.text, systemImage: recent.icon)
                                        .lineLimit(2)
                                }
                                .frame(maxWidth: .infinity)
                                .disabled(busy)
                            }
                        }
                    }
                    if busy {
                        ProgressView(plan == nil ? "Planning…" : "Sending…")
                    }
                    if let problem {
                        Text(problem)
                            .font(.footnote)
                            .foregroundStyle(.red)
                            .id(Self.problemId)
                    }
                }
            }
            .onChange(of: problem) { _, problem in
                if problem != nil { withAnimation { scroller.scrollTo(Self.problemId) } }
            }
        }
        .navigationTitle("Talk")
        .navigationDestination(isPresented: $picking) {
            if let pick = plan?.pick {
                TalkPickView(pick: pick) { choose($0) }
            }
        }
    }

    private static let problemId = "problem"

    private func makePlan(_ words: String) {
        let sentence = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !sentence.isEmpty, !busy else { return }
        said = sentence
        busy = true
        problem = nil
        Task {
            let reply = await phone.plan(sentence)
            busy = false
            if let answered = reply.answer {
                answer = answered
                WatchRecents.noteTalk(sentence, icon: TalkAnswerCard.icon)
                recents = WatchRecents.talks
            } else if let planned = reply.plan {
                plan = planned
            } else {
                fail(reply.error ?? "The Mac couldn't do it.")
            }
        }
    }

    private func choose(_ option: WatchOption) {
        guard let plan else { return }
        busy = true
        problem = nil
        Task {
            let reply = await phone.pick(plan, option)
            busy = false
            if let picked = reply.plan {
                self.plan = picked
            } else {
                fail(reply.error ?? "The Mac couldn't do it.")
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
                fail(error)
            } else {
                WatchRecents.noteTalk(said, icon: plan.icon)
                recents = WatchRecents.talks
                WKInterfaceDevice.current().play(.success)
                dismiss()
            }
        }
    }

    private func fail(_ reason: String) {
        problem = reason
        WKInterfaceDevice.current().play(.failure)
    }
}
