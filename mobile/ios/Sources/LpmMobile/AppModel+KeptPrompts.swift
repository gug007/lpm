import UIKit
import UserNotifications

extension AppModel {
    private static let errandTimeout: TimeInterval = 60
    /// Opening a project on the Mac brings its tabs back, which takes a moment.
    private static let tabsReturn: Duration = .seconds(4)

    /// The prompt to keep for a tab's agent. Nil for what only waits in memory: a shell
    /// command, one the agent would run as such included, since running it late could do harm.
    func keptPrompt(_ text: String, terminal id: String, project: String, label: String, todo: String?,
                    draft: String? = nil) -> KeptPrompt? {
        guard !demoMode, !isVisit, let mac = activeMacId,
              let tab = terminals[project]?.first(where: { $0.id == id }), tab.agentRunning,
              !ComposerShell.runsAsShell(agent: tab.cli, text: text) else { return nil }
        return KeptPrompt(mac: mac, project: project, terminal: id, tab: tab.tabKey, label: label,
                          agent: tab.cli, text: text, todo: todo, draft: draft)
    }

    /// The prompts kept for a tab, as its composer shows them.
    func waitingPrompts(terminal id: String, project: String) -> [WaitingPrompt] {
        guard !demoMode, !isVisit, let mac = activeMacId else { return [] }
        let tab = terminals[project]?.first { $0.id == id }?.tabKey ?? id
        return outbox.prompts(on: mac, project: project, terminal: id, tab: tab).map(WaitingPrompt.init)
    }

    /// Whether a kept prompt goes through the Mac's own queue rather than being typed
    /// into the terminal on screen: one whose agent asks something by now, which the queue
    /// holds it for, or that has waited a while and finds the agent anywhere.
    func leavesToOutbox(_ prompt: WaitingPrompt, terminal: String, project: String) -> Bool {
        guard prompt.kept else { return false }
        if outbox.sending.contains(prompt.id) { return true }
        guard queued.available else { return false }
        return Date().timeIntervalSince(prompt.queuedAt) >= QueuedAction.lifetime
            || holdsPrompts(terminal: terminal, project: project)
    }

    /// Send the prompts kept for every Mac that answers: the live one over its link,
    /// any other, or all of them from the background, over a short link of its own.
    func sendKeptPrompts() async {
        guard !demoMode, !isVisit, readMacs(), outbox.begin() else { return }
        repeat { await sweepKeptPrompts() } while outbox.goAgain()
    }

    private func sweepKeptPrompts() async {
        outbox.dropStale()
        let now = Date()
        for prompt in outbox.waiting where prompt.overdue(at: now) {
            stopWaiting(prompt, "Your \(machineNoun(prompt.mac)) didn't answer for a week.")
        }
        // All at once: one that's off would hold up the others for as long as it's dialed.
        await withTaskGroup(of: Void.self) { group in
            for (macId, prompts) in Dictionary(grouping: outbox.waiting, by: \.mac) {
                group.addTask { await self.sendKept(prompts, to: macId) }
            }
        }
    }

    private func sendKept(_ prompts: [KeptPrompt], to macId: UUID) async {
        guard let record = macs.first(where: { $0.localId == macId }) else { return outbox.forget(macId) }
        if macId == activeMacId, UIApplication.shared.applicationState != .background {
            guard connection == .ready, let client, !client.isVerifying else { return }
            let away = prompts.filter { !typesSoon($0) }
            await send(away, over: client) { [weak self] in self?.terminals[$0] ?? [] }
        } else if record.via == nil {
            await sendOnErrand(prompts, to: record)
        }
    }

    /// Its terminal is on screen, asks nothing, and it hasn't waited long: it's typed in
    /// there once the screen is back, as if it had just been sent.
    private func typesSoon(_ prompt: KeptPrompt) -> Bool {
        terminalScreens.current(prompt.terminal) != nil
            && Date().timeIntervalSince(prompt.queuedAt) < QueuedAction.lifetime
            && !holdsPrompts(terminal: prompt.terminal, project: prompt.project)
    }

    private func sendOnErrand(_ prompts: [KeptPrompt], to mac: MacRecord) async {
        _ = await MacErrand.run(to: mac, deviceName: UIDevice.current.name,
                                timeout: Self.errandTimeout) { [weak self] client, done in
            guard let self else { return done(false) }
            var tabs: [String: [TerminalInfo]] = [:]
            client.onTerminals = { tabs[$0] = $1 }
            client.onPromptAnswer = { [weak self] in self?.outbox.answered($0, $1) }
            Task {
                await self.send(prompts, over: client) { tabs[$0] ?? [] }
                // The last frames leave before the link closes.
                try? await Task.sleep(for: .milliseconds(500))
                done(true)
            }
        }
    }

    private func send(_ prompts: [KeptPrompt], over client: LpmClient,
                      tabs: (String) -> [TerminalInfo]) async {
        // A Mac without the queue takes them in the terminal, once its tab is opened.
        guard client.hostFeatures.contains(LpmClient.queuedPromptsFeature) else { return }
        var opened: Set<String> = []
        for prompt in prompts {
            var answer = await outbox.ask(prompt, over: client)
            if case .refused = answer, opened.insert(prompt.project).inserted {
                client.requestTerminals(project: prompt.project)
                try? await Task.sleep(for: Self.tabsReturn)
                answer = await outbox.ask(prompt, over: client)
            }
            let open = tabs(prompt.project).first { $0.id == prompt.terminal || $0.tabKey == prompt.tab }
            switch answer {
            case .none:
                return
            case .taken:
                if let todo = prompt.todo { noteTodoSent(todo, prompt, in: open?.id ?? prompt.terminal, over: client) }
                outbox.remove(prompt.id)
                composerDropped(prompt.id)
                if UIApplication.shared.applicationState != .active { announce(prompt) }
            case .refused(let reason) where open != nil:
                stopWaiting(prompt, reason)
            case .refused:
                client.historySaveDraft(message: ConversationAgentsTray.typed(prompt.text), project: prompt.project, id: nil,
                                        label: prompt.label, images: nil, draft: prompt.draft)
                outbox.remove(prompt.id)
                composerDropped(prompt.id)
                announce(prompt, failure: "Its tab is closed. The prompt is in the project's History, under Drafts.")
            }
        }
    }

    private func noteTodoSent(_ todo: String, _ prompt: KeptPrompt, in terminal: String, over client: LpmClient) {
        if client === self.client {
            todos.noteSent(todo, in: terminal)
        } else if client.hostFeatures.contains(LpmClient.todoRunInTabFeature) {
            client.todoRun(id: todo, agent: prompt.agent, tab: terminal)
        }
    }

    private func stopWaiting(_ prompt: KeptPrompt, _ reason: String) {
        outbox.fail(prompt.id, reason)
        composerStopped(prompt.id)
        announce(prompt, failure: reason)
    }

    private func machineNoun(_ mac: UUID) -> String {
        macs.first { $0.localId == mac }?.noun ?? "computer"
    }

    /// How a prompt that waited went, where the tab itself may be off screen. A tap opens it.
    private func announce(_ prompt: KeptPrompt, failure: String? = nil) {
        let project = projectLabel(prompt.project)
        let content = UNMutableNotificationContent()
        content.title = failure == nil ? "Prompt sent to \(project)" : "Couldn't send a prompt to \(project)"
        let text = ConversationAgentsTray.typed(prompt.text)
        content.body = [failure, String(text.prefix(200))].compactMap { $0 }.joined(separator: "\n")
        content.threadIdentifier = prompt.project
        var info: [String: Any] = ["project": prompt.project, "target": "terminal", "terminalId": prompt.terminal]
        if let serverId = macs.first(where: { $0.localId == prompt.mac })?.serverId { info["serverId"] = serverId }
        if failure != nil { info[WaitingHeadsUp.marker] = true }
        content.userInfo = info
        UNUserNotificationCenter.current().add(
            UNNotificationRequest(identifier: "prompt-\(prompt.id)", content: content, trigger: nil))
    }
}
