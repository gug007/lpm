import Foundation

/// Undoing an agent's turn (PROTOCOL.md, Undoing an agent's turn): asks the Mac
/// what undoing would do, asks the reader, undoes, and offers to bring the files
/// back. The desktop's undoTurn/useUndoTurn.ts.
extension AppModel {
    /// The Mac undoes a turn from the files lpm saved as it started.
    var canUndoTurn: Bool {
        client?.hostFeatures.contains(LpmClient.undoTurnFeature) == true
    }

    /// The Mac undoes one file of a turn.
    var canUndoFile: Bool {
        client?.hostFeatures.contains(LpmClient.undoFileFeature) == true
    }

    /// Asks the Mac what undoing `target`'s turn would do, then the reader whether to.
    func startUndoTurn(_ target: UndoTarget) {
        guard canUndoTurn, let client, !undoTurns.checking.contains(target.terminal) else { return }
        undoTurns.checking.insert(target.terminal)
        Task {
            defer { undoTurns.checking.remove(target.terminal) }
            do {
                let plan = try await undoTurns.plans.request {
                    if let file = target.file {
                        client.undoFilePlan(terminalId: target.terminal, checkpoint: target.checkpoint,
                                            path: file.path, reqId: $0)
                    } else {
                        client.undoTurnPlan(checkpoint: target.checkpoint, paths: target.paths, reqId: $0)
                    }
                }
                undoTurns.ask = UndoTurnAsk(target: target, plan: plan)
            } catch {
                failed(target.terminal, error, file: target.file)
            }
        }
    }

    /// A tap while the tab's agent works, which may be changing the same files.
    func holdUndoTurn(terminal: String) {
        Haptics.warning()
        undoTurns.show(TurnToast(terminal: terminal, text: UndoTurnText.waitForAgent))
    }

    /// The reader's answer to the undo asked about, once: a dismissed question and its
    /// button both answer it.
    func answerUndoTurn(_ ask: UndoTurnAsk, go: Bool) {
        guard undoTurns.ask?.id == ask.id else { return }
        undoTurns.ask = nil
        guard go, let client else { return }
        let target = ask.target
        let plan = ask.plan
        undoTurns.show(TurnToast(terminal: target.terminal, text: UndoTurnText.busy(plan, file: target.file),
                                 busy: true))
        Task {
            do {
                let undo = try await undoTurns.undos.request {
                    if let file = target.file {
                        client.undoFile(terminalId: target.terminal, checkpoint: target.checkpoint, path: file.path,
                                        reqId: $0)
                    } else {
                        client.undoTurn(terminalId: target.terminal, checkpoint: target.checkpoint,
                                        whole: !plan.applies, reqId: $0)
                    }
                }
                Haptics.success()
                undoTurns.show(TurnToast(terminal: target.terminal, text: UndoTurnText.done(plan, file: target.file),
                                         undo: undo.isEmpty ? nil : undo,
                                         tell: target.prompt.map {
                                             UndoTurnText.tellAgent($0, file: target.file?.from)
                                         }))
            } catch {
                failed(target.terminal, error, file: target.file)
            }
        }
    }

    /// The toast's Undo: the files go back as they were before the undo.
    func bringBackFiles(terminal: String, undo: String) {
        guard let client else { return }
        undoTurns.show(TurnToast(terminal: terminal, text: UndoTurnText.bringingBack, busy: true))
        Task {
            do {
                _ = try await undoTurns.redos.request { client.undoTurnRedo(terminalId: terminal, undo: undo, reqId: $0) }
                Haptics.success()
                undoTurns.show(TurnToast(terminal: terminal, text: UndoTurnText.filesBack))
            } catch {
                failed(terminal, error)
            }
        }
    }

    /// The turns `terminal`'s agent took that lpm can undo, newest first.
    func undoableTurns(terminal: String) async throws -> [TurnCheckpoint] {
        guard let client else { throw MacRequestError.disconnected }
        return try await undoTurns.lists.request { client.undoTurns(terminalId: terminal, reqId: $0) }
    }

    /// The rewind's plan with what lpm puts back, keeping its checkpoint only when lpm
    /// holds every file Claude edited since: then lpm puts the files back and Claude only
    /// the conversation.
    func withLpmFiles(_ plan: ConversationRewind.Plan) async -> ConversationRewind.Plan {
        var bare = plan
        bare.checkpoint = nil
        guard canUndoTurn, let client, let checkpoint = plan.checkpoint, plan.changed > 0 else { return bare }
        let lpm = try? await undoTurns.plans.request {
            client.undoTurnPlan(checkpoint: checkpoint, paths: plan.paths, since: true, reqId: $0)
        }
        guard let lpm, lpm.covered else { return bare }
        // An older Mac says nothing of the later turns, and puts every file back.
        var full = plan
        full.files = lpm.since
            ? .init(count: lpm.files, whole: !lpm.applies, others: lpm.others)
            : .init(count: plan.changed, whole: true, others: lpm.others)
        return full
    }

    private func failed(_ terminal: String, _ error: Error, file: UndoTarget.File? = nil) {
        Haptics.warning()
        let why = error.localizedDescription
        undoTurns.show(file.map { TurnToast(terminal: terminal, text: UndoTurnText.failed($0), detail: why) }
            ?? TurnToast(terminal: terminal, text: why))
    }

    func wireUndoTurn(_ c: LpmClient) {
        c.onUndoTurns = { [weak self] reqId, turns, error in
            self?.undoTurns.lists.deliver(reqId: reqId, turns, error: error)
        }
        c.onUndoTurnPlan = { [weak self] reqId, plan, error in
            self?.undoTurns.plans.deliver(reqId: reqId, plan, error: error)
        }
        c.onUndoTurn = { [weak self] reqId, undo, error in
            self?.undoTurns.undos.deliver(reqId: reqId, error == nil ? undo ?? "" : nil, error: error)
        }
        c.onUndoTurnRedo = { [weak self] reqId, error in
            self?.undoTurns.redos.deliver(reqId: reqId, error == nil ? true : nil, error: error)
        }
    }
}
