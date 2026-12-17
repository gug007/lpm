import UIKit

/// Talk for lpm Link on the Watch: the sentence goes to the Mac the iPhone
/// works with — on the live session when the app has one, else on a connection
/// of its own — and the plan comes back in rows. A project or agent the sentence
/// didn't name can be chosen on the Watch; approving runs exactly the plan the
/// Watch showed, kept here by its id.
@MainActor
final class WatchTalk {
    weak var model: AppModel?

    private static let planTimeout: TimeInterval = 60
    private static let runTimeout: TimeInterval = 30
    private struct Kept {
        let id: String
        var plan: TalkPlan
        let serverId: String?
        let wording: TalkWording
        let candidates: [String]
    }

    private var kept: Kept?

    func plan(_ text: String) async -> WatchReply {
        let sentence = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !sentence.isEmpty else { return .failed("Say what should happen.") }
        let reply: TalkPlanReply?
        let serverId: String?
        if let model, model.talk.available, model.link.isReady {
            serverId = model.activeRecord?.serverId
            reply = try? await model.talk.requestPlan(sentence)
        } else {
            guard let mac = Self.activeMac else { return .failed("Open lpm Link on your iPhone and connect to a Mac.") }
            serverId = mac.serverId
            switch await Self.errandPlan(mac, sentence) {
            case .success(let planned): reply = planned
            case .failure(let error): return .failed(error.message)
            }
        }
        guard let reply else { return .failed("The Mac didn't answer. Try again.") }
        if let answer = reply.answer {
            return WatchReply(answer: WatchAnswer(title: answer.title, lines: answer.lines))
        }
        guard let plan = reply.plan else {
            return .failed(reply.unsupported ? "Update lpm on your Mac to use Talk." : reply.error)
        }
        let wording = TalkWording(projects: model?.projects ?? [], agents: model?.agentLaunch.options ?? [],
                                  tabs: reply.tabs)
        let made = Kept(id: UUID().uuidString, plan: plan, serverId: serverId, wording: wording,
                        candidates: reply.candidates)
        kept = made
        return WatchReply(plan: Self.shown(made))
    }

    func pick(_ id: String, option: String) -> WatchReply {
        guard var made = kept, made.id == id else { return .failed("That plan is gone. Make it again.") }
        let pick = Self.pick(for: made.plan, wording: made.wording, candidates: made.candidates)
        guard let picked = Self.picked(made.plan, option: option, from: pick) else {
            return .failed("That choice isn't there any more.")
        }
        made.plan = picked
        kept = made
        return WatchReply(plan: Self.shown(made))
    }

    private static func shown(_ made: Kept) -> WatchPlan {
        var plan = shown(made.plan, id: made.id, wording: made.wording, candidates: made.candidates)
        if made.serverId == DemoServer.serverId { plan.demo = true }
        return plan
    }

    static func shown(_ plan: TalkPlan, id: String, wording: TalkWording, candidates: [String]) -> WatchPlan {
        WatchPlan(id: id, title: plan.stepCount, icon: wording.icon(plan), steps: wording.steps(plan),
                  prompt: plan.prompt, footnote: wording.footnote(plan), canRun: plan.canRun,
                  button: plan.later ? "Schedule" : "Approve",
                  pick: pick(for: plan, wording: wording, candidates: candidates))
    }

    /// What the plan lacks that the Watch can fill: a new agent's project (the
    /// ones the sentence could mean, then the rest), or a message's agent.
    static func pick(for plan: TalkPlan, wording: TalkWording, candidates: [String]) -> WatchPick? {
        switch plan.kind {
        case .agent where plan.project.isEmpty:
            var listed = Set<String>()
            let names = (candidates + wording.projects.map(\.name)).filter { listed.insert($0).inserted }
            let options = names.map { WatchOption(id: $0, title: wording.projectTitle($0)) }
            return options.isEmpty ? nil : WatchPick(title: "Project", options: options)
        case .send where !wording.tabs.contains(where: { $0.key == plan.tab }):
            let options = wording.tabs.map { WatchOption(id: $0.key, title: wording.tabTitle($0.key)) }
            return options.isEmpty ? nil : WatchPick(title: "Agent", options: options)
        default:
            return nil
        }
    }

    static func picked(_ plan: TalkPlan, option: String, from pick: WatchPick?) -> TalkPlan? {
        guard let pick, pick.options.contains(where: { $0.id == option }) else { return nil }
        var plan = plan
        if plan.kind == .agent { plan.project = option } else { plan.tab = option }
        return plan
    }

    func run(_ id: String) async -> WatchReply {
        guard let kept, kept.id == id else { return .failed("That plan is gone. Make it again.") }
        guard kept.plan.canRun else { return .failed("Finish this plan on your iPhone.") }
        let error: String?
        if let model, model.link.isReady, model.talk.available, model.activeRecord?.serverId == kept.serverId {
            do {
                error = try await model.talk.requestRun(kept.plan).error
            } catch {
                return .failed(error.localizedDescription)
            }
        } else {
            guard let mac = MacErrand.mac(serverId: kept.serverId) else {
                return .failed("This Mac isn't on this phone any more.")
            }
            error = await Self.errandRun(mac, kept.plan)
        }
        if error == nil { self.kept = nil }
        return WatchReply(error: error)
    }

    /// The Mac the app last worked with, when the phone reaches it directly.
    private static var activeMac: MacRecord? {
        let records = MacStore.loadRecords()
        let active = MacStore.loadActiveId().flatMap { id in records.first { $0.localId == id } } ?? records.first
        return active.flatMap { $0.via == nil ? $0 : nil }
    }

    private struct Failure: Error {
        let message: String
    }

    private static func errandPlan(_ mac: MacRecord, _ sentence: String) async -> Result<TalkPlanReply, Failure> {
        var reply: TalkPlanReply?
        var old = false
        let reqId = UUID().uuidString
        let finished = await MacErrand.run(to: mac, deviceName: UIDevice.current.name, timeout: planTimeout) { client, done in
            guard client.hostFeatures.contains(LpmClient.talkFeature) else {
                old = true
                done(true)
                return
            }
            client.onTalkPlan = { planned in
                guard planned.reqId == reqId else { return }
                reply = planned
                done(true)
            }
            client.talkPlan(reqId: reqId, text: sentence, can: Wire.watchTalkCan)
        }
        if old { return .failure(Failure(message: "Update lpm on \(mac.displayName) to use Talk.")) }
        guard finished, let reply else { return .failure(Failure(message: "Couldn't reach \(mac.displayName).")) }
        return .success(reply)
    }

    private static func errandRun(_ mac: MacRecord, _ plan: TalkPlan) async -> String? {
        var error: String?
        let reqId = UUID().uuidString
        let finished = await MacErrand.run(to: mac, deviceName: UIDevice.current.name, timeout: runTimeout) { client, done in
            client.onTalkRun = { ran in
                guard ran.reqId == reqId else { return }
                error = ran.error
                done(true)
            }
            client.talkRun(reqId: reqId, plan: plan)
        }
        return finished ? error : "Couldn't reach \(mac.displayName)."
    }
}
