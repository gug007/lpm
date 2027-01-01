import Foundation

// Wire types for the lpm mobile ↔ desktop protocol. See ../../PROTOCOL.md.
// Inbound frames are decoded leniently (unknown `t` is ignored); outbound frames
// are small dictionaries encoded to compact JSON text.

enum Wire {
    // MARK: Outbound

    static func json(_ obj: [String: Any]) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: obj),
              let s = String(data: data, encoding: .utf8) else { return "{}" }
        return s
    }

    /// `replaces` (optional) names a device record on the Mac this pairing should
    /// retire — a re-pair after the Mac lost this phone's credential, which would
    /// otherwise leave the dead record authorized forever. Omitted when absent, so
    /// older Macs (which ignore unknown keys) behave exactly as before.
    ///
    /// Every first frame carries `phoneId`, this install's own id, so a Mac can
    /// refuse a phone it removed whichever credential or Mac it comes through.
    static func pair(code: String, name: String, phoneId: String, replaces: String? = nil) -> String {
        var obj: [String: Any] = ["t": "pair", "code": code, "name": name, "phoneId": phoneId]
        if let replaces, !replaces.isEmpty { obj["replaces"] = replaces }
        return json(obj)
    }
    /// Request approve-on-Mac pairing: no code, the Mac shows an Allow dialog with a
    /// match code the phone also displays. Sent as the first frame in that mode.
    static func pairRequest(name: String, phoneId: String, replaces: String? = nil) -> String {
        var obj: [String: Any] = ["t": "pairRequest", "name": name, "phoneId": phoneId]
        if let replaces, !replaces.isEmpty { obj["replaces"] = replaces }
        return json(obj)
    }
    /// `away` for an app that isn't on screen, so the Mac keeps sending it alerts.
    static func auth(deviceId: String, token: String, phoneId: String, away: Bool = false) -> String {
        var obj: [String: Any] = ["t": "auth", "deviceId": deviceId, "token": token, "phoneId": phoneId]
        if away { obj["active"] = false }
        return json(obj)
    }
    /// Sign in to the Mac and ask it to carry this connection to one of the
    /// machines it connects to; the machine then answers as itself.
    static func relay(deviceId: String, token: String, slug: String, phoneId: String) -> String {
        json(["t": "relay", "deviceId": deviceId, "token": token, "slug": slug, "phoneId": phoneId])
    }
    /// Ask the Mac to forget this phone: the user removed it here.
    static func unpair(deviceId: String, token: String, phoneId: String) -> String {
        json(["t": "unpair", "deviceId": deviceId, "token": token, "phoneId": phoneId])
    }
    static func projects() -> String { json(["t": "projects"]) }
    static func sidebar() -> String { json(["t": "sidebar"]) }
    static func stats(days: Int, machine: String? = nil, fresh: Bool = false) -> String {
        var o: [String: Any] = ["t": "stats", "days": days]
        if let machine { o["machine"] = machine }
        if fresh { o["fresh"] = true }
        return json(o)
    }
    static func limits() -> String { json(["t": "limits"]) }
    /// A Usage card's "Read it now", only for a Mac whose `features` has "readUsage".
    static func readUsage(_ account: String) -> String { json(["t": "readUsage", "account": account]) }
    /// Limit reminders, only for a Mac whose `features` has "limitReminders".
    static func limitReminders() -> String { json(["t": "limitReminders"]) }
    /// `lpm generate` requests waiting on the Mac, only for a Mac whose `features`
    /// has "generateApproval".
    static func generateRequests() -> String { json(["t": "generateRequests"]) }
    static func answerGenerate(id: String, decision: String, prompt: String?, key: String?) -> String {
        var o: [String: Any] = ["t": "answerGenerate", "id": id, "decision": decision]
        if let prompt { o["prompt"] = prompt }
        if let key, !key.isEmpty { o["key"] = key }
        return json(o)
    }
    /// `lpm signin` requests waiting on the Mac, only for a Mac whose `features`
    /// has "signinApproval".
    static func signinRequests() -> String { json(["t": "signinRequests"]) }
    /// "deny" or "self" while a request asks, "done" or "cancel" while signing in.
    /// `login` is the account picked here, `password` a new one for a login the site refused.
    static func answerSignin(
        id: String, decision: String, always: Bool = false, code: String? = nil, login: String? = nil, password: String? = nil
    ) -> String {
        var frame: [String: Any] = ["t": "answerSignin", "id": id, "decision": decision]
        if always { frame["always"] = true }
        if let code { frame["code"] = code }
        if let login { frame["login"] = login }
        if let password { frame["password"] = password }
        return json(frame)
    }
    /// Stop everything: every agent browser closed and signed out, every Always
    /// login back on Ask. Only for a Mac whose `features` has "signinStop".
    static func stopSignins() -> String { json(["t": "stopSignins"]) }
    static func setLimitReminder(limit: String, window: String, resetsAt: Int, name: String) -> String {
        json(["t": "setLimitReminder", "limit": limit, "window": window, "resetsAt": resetsAt, "name": name])
    }
    static func clearLimitReminder(limit: String, window: String) -> String {
        json(["t": "clearLimitReminder", "limit": limit, "window": window])
    }
    /// Asks a machine to wake another one, only when its `features` has "wake".
    static func wake(targets: [WakeTarget], port: Int) -> String {
        json(["t": "wake", "port": port, "targets": targets.map(\.json)])
    }
    static func weeklyRecap(_ pick: RecapPick, fresh: Bool) -> String {
        var o: [String: Any] = ["t": "weeklyRecap", "week": pick.week.rawValue]
        if pick.period == .month { o["period"] = pick.period.rawValue }
        if fresh { o["fresh"] = true }
        return json(o)
    }
    static func ttsSpeak(reqId: String, text: String) -> String {
        json(["t": "ttsSpeak", "reqId": reqId, "text": text])
    }
    static func terminals(project: String) -> String { json(["t": "terminals", "project": project]) }
    static func slash(id: String, project: String) -> String {
        json(["t": "slash", "id": id, "project": project])
    }
    /// An upload carrying a per-upload `reqId` (UUID) the server echoes back, so the
    /// phone matches each reply to its chip independent of order (uploads run on a
    /// worker thread). `name` saves the blob under its original basename (files).
    static func upload(id: String, data: String, mime: String, name: String?, reqId: String) -> String {
        var obj: [String: Any] = ["t": "upload", "id": id, "data": data, "mime": mime, "reqId": reqId]
        if let name, !name.isEmpty { obj["name"] = name }
        return json(obj)
    }
    /// The chunked attach, for a Mac whose `features` has "fileUpload": begin
    /// with the name and size, send each piece at its offset after the last one
    /// is acknowledged, then `uploadDone` answers with the path to paste.
    static func uploadBegin(id: String, name: String, bytes: Int64, reqId: String) -> String {
        json(["t": "uploadBegin", "id": id, "name": name, "bytes": bytes, "reqId": reqId])
    }
    static func uploadChunk(id: String, uploadId: String, offset: Int64, data: String, reqId: String) -> String {
        json(["t": "uploadChunk", "id": id, "uploadId": uploadId, "offset": offset, "b64": data,
              "reqId": reqId])
    }
    static func uploadDone(id: String, uploadId: String, reqId: String) -> String {
        json(["t": "uploadDone", "id": id, "uploadId": uploadId, "reqId": reqId])
    }
    /// No `reqId`: the Mac answers an abort with nothing.
    static func uploadAbort(id: String, uploadId: String) -> String {
        json(["t": "uploadAbort", "id": id, "uploadId": uploadId])
    }
    /// A take the Mac transcribes, for one whose `features` has "dictation". `pcm` is
    /// base64 of 16-bit little-endian mono samples at 16 kHz. `hint` "talk" asks for
    /// the names a Talk sentence is likely to hold.
    static func dictateStart(id: String, hint: String? = nil) -> String {
        var o: [String: Any] = ["t": "dictateStart", "id": id]
        if let hint { o["hint"] = hint }
        return json(o)
    }
    static func dictateAudio(id: String, pcm: String) -> String {
        json(["t": "dictateAudio", "id": id, "pcm": pcm])
    }
    static func dictateStop(id: String) -> String { json(["t": "dictateStop", "id": id]) }
    static func dictateCancel(id: String) -> String { json(["t": "dictateCancel", "id": id]) }
    static func mentions(project: String) -> String { json(["t": "mentions", "project": project]) }
    static func history(project: String, q: String) -> String {
        json(["t": "history", "project": project, "q": q])
    }
    static func historyAdd(project: String, id: String, label: String, text: String, draft: String? = nil) -> String {
        var o: [String: Any] = ["t": "historyAdd", "project": project, "id": id, "label": label, "text": text]
        if let draft { o["draft"] = draft }
        return json(o)
    }
    static func status(project: String) -> String { json(["t": "status", "project": project]) }
    /// Dismiss a finished agent status. Clears every entry on `paneId` holding
    /// `value`, exactly like the desktop's tab-click dismiss.
    static func clearStatus(project: String, paneId: String, value: String) -> String {
        json(["t": "clearStatus", "project": project, "paneId": paneId, "value": value])
    }
    /// Only for a Mac whose `features` has "agentArchive".
    static func archiveStatus(project: String, keys: [String]) -> String {
        json(["t": "archiveStatus", "project": project, "keys": keys])
    }
    static func markStatusSeen(project: String, keys: [String]) -> String {
        json(["t": "markStatusSeen", "project": project, "keys": keys])
    }
    static func markStatusUnread(project: String, keys: [String]) -> String {
        json(["t": "markStatusUnread", "project": project, "keys": keys])
    }
    /// Only for a Mac whose `features` has "finishPaused".
    static func finishPaused(project: String, keys: [String]) -> String {
        json(["t": "finishPaused", "project": project, "keys": keys])
    }
    static func jobs() -> String { json(["t": "jobs", "issueEvents": true]) }
    static func jobHistory(project: String, jobId: String) -> String {
        json(["t": "jobHistory", "project": project, "jobId": jobId])
    }
    static func jobLiveOutput(project: String, jobId: String) -> String {
        json(["t": "jobLiveOutput", "project": project, "jobId": jobId])
    }
    static func runJob(project: String, jobId: String) -> String {
        json(["t": "runJob", "project": project, "jobId": jobId])
    }
    static func stopJob(project: String, jobId: String) -> String {
        json(["t": "stopJob", "project": project, "jobId": jobId])
    }
    static func takeOverJob(project: String, jobId: String) -> String {
        json(["t": "takeOverJob", "project": project, "jobId": jobId])
    }
    static func continueJobRun(project: String, jobId: String, at: Int) -> String {
        json(["t": "continueJobRun", "project": project, "jobId": jobId, "at": at])
    }
    /// Only for a Mac whose `features` has "pauseJobs"; without `until` the pause
    /// lasts until `resumeJobs`.
    static func pauseJobs(until: Int?) -> String {
        var o: [String: Any] = ["t": "pauseJobs"]
        if let until { o["until"] = until }
        return json(o)
    }
    static func resumeJobs() -> String { json(["t": "resumeJobs"]) }
    /// Only for a Mac whose `features` has "skipJobRun": leaves out the automation's
    /// next run, seen due at `seen`, or puts it back.
    static func skipJobRun(project: String, jobId: String, skip: Bool, seen: Int?) -> String {
        var o: [String: Any] = ["t": "skipJobRun", "project": project, "jobId": jobId, "skip": skip]
        if let seen { o["seen"] = seen }
        return json(o)
    }
    /// Only for a Mac whose `features` has "mailPreview": the emails of the last 30 days
    /// that would have started the automation.
    static func mailPreview(project: String, jobId: String) -> String {
        json(["t": "mailPreview", "project": project, "jobId": jobId])
    }
    static func setJobEnabled(project: String, jobId: String, enabled: Bool) -> String {
        json(["t": "setJobEnabled", "project": project, "jobId": jobId, "enabled": enabled])
    }
    /// `at` reads the run the user opened and everything under it; without one,
    /// the whole automation is read.
    static func markJobSeen(project: String, jobId: String, at: Int?) -> String {
        var o: [String: Any] = ["t": "markJobSeen", "project": project, "jobId": jobId]
        if let at { o["at"] = at }
        return json(o)
    }
    static func markAllJobsSeen() -> String { json(["t": "markAllJobsSeen"]) }
    static func sendJobFollowup(project: String, jobId: String, at: Int, message: String,
                                agent: String, model: String, effort: String) -> String {
        json(["t": "sendJobFollowup", "project": project, "jobId": jobId, "at": at,
              "message": message, "agent": agent, "model": model, "effort": effort])
    }
    static func answerJobQuestion(project: String, jobId: String, askId: String,
                                  answers: [String: Any]) -> String {
        json(["t": "answerJobQuestion", "project": project, "jobId": jobId, "askId": askId,
              "answers": answers])
    }
    static func dismissJobQuestion(project: String, jobId: String, askId: String) -> String {
        json(["t": "dismissJobQuestion", "project": project, "jobId": jobId, "askId": askId])
    }
    static func jobConfig(project: String, jobId: String, source: String) -> String {
        json(["t": "jobConfig", "project": project, "jobId": jobId, "source": source])
    }
    static func saveJob(id: String, source: String, project: String, job: [String: Any]) -> String {
        json(["t": "saveJob", "id": id, "source": source, "project": project, "job": job])
    }
    static func deleteJob(id: String, source: String, project: String, deleteCopies: Bool) -> String {
        json(["t": "deleteJob", "id": id, "source": source, "project": project,
              "deleteCopies": deleteCopies])
    }
    /// Subscribe to a terminal's output. `from` is the byte-stream offset this
    /// phone already applied: the Mac then replies with just the slice missed
    /// since (keeping the screen as-is) instead of a full screen replay. `chat`:
    /// the screen shows the terminal as a chat, which leaves control where it is.
    static func sub(id: String, from: Int? = nil, chat: Bool = false) -> String {
        var body: [String: Any] = ["t": "sub", "id": id]
        if let from { body["from"] = from }
        if chat { body["chat"] = true }
        return json(body)
    }
    static func unsub(id: String) -> String { json(["t": "unsub", "id": id]) }
    /// Take control of a terminal shown live elsewhere (the "Take control" button).
    static func claim(id: String) -> String { json(["t": "claim", "id": id]) }
    /// The screen switched to its chat: stop presenting the terminal, keep its stream.
    static func release(id: String) -> String { json(["t": "release", "id": id]) }
    /// `hold`: the Mac may keep output back while this phone is away.
    static func presence(active: Bool) -> String {
        json(["t": "presence", "active": active, "hold": true])
    }
    static func input(id: String, data: String) -> String { json(["t": "in", "id": id, "d": data]) }
    /// The Enter that sends a message typed for an agent. This phone's screen can lag, so
    /// the Mac leaves out one that would answer a question, or that comes `again` for
    /// nothing. An older Mac just presses it.
    static func enter(id: String, again: Bool) -> String {
        json(["t": "in", "id": id, "d": "\r", "again": again])
    }
    static func resize(id: String, cols: Int, rows: Int) -> String {
        json(["t": "resize", "id": id, "cols": cols, "rows": rows])
    }
    /// `prompt` only for a Mac with `actionPrompt`: the first prompt for the agent
    /// the action opens.
    static func runAction(project: String, action: String,
                          inputValues: [String: String] = [:], confirmed: Bool = false,
                          prompt: String = "", account: SessionAccount? = nil) -> String {
        var o: [String: Any] = ["t": "runAction", "project": project, "action": action,
                                "inputValues": inputValues, "confirmed": confirmed]
        if !prompt.isEmpty { o["prompt"] = prompt }
        if let account {
            o["agent"] = account.tool
            o["account"] = account.id
        }
        return json(o)
    }
    static func runActionBackground(project: String, action: String,
                                    inputValues: [String: String], runId: String) -> String {
        json(["t": "runActionBackground", "project": project, "action": action,
              "inputValues": inputValues, "runId": runId])
    }
    static func actionBgOutput(project: String, runId: String) -> String {
        json(["t": "actionBgOutput", "project": project, "runId": runId])
    }
    static func cancelActionBackground(runId: String) -> String {
        json(["t": "cancelActionBackground", "runId": runId])
    }
    static func backgroundRuns(project: String) -> String {
        json(["t": "backgroundRuns", "project": project])
    }
    /// A launch with an agent only for a Mac whose `features` has "agentLaunch";
    /// without one it's the plain shell every Mac opens, with `typed` at its
    /// prompt for one that has "terminalTyped", or installing the agent named by
    /// `install`, which the Mac said it doesn't have.
    static func newTerminal(project: String, launch: AgentLaunch = AgentLaunch(), typed: String = "",
                            install: String = "") -> String {
        var o: [String: Any] = ["t": "newTerminal", "project": project]
        if launch.agent.isEmpty, !install.isEmpty { o["install"] = install }
        if launch.agent.isEmpty, !typed.isEmpty { o["typed"] = typed }
        if !launch.agent.isEmpty {
            o["agent"] = launch.agent
            for (key, value) in [("model", launch.model), ("effort", launch.effort), ("mode", launch.mode),
                                 ("prompt", launch.prompt), ("account", launch.account)]
            where !value.isEmpty {
                o[key] = value
            }
        }
        return json(o)
    }
    static func agentOptions() -> String { json(["t": "agentOptions"]) }
    static func agentSessions(project: String, search: String, limit: Int) -> String {
        json(["t": "agentSessions", "project": project, "search": search, "limit": limit])
    }
    static func chatSearch(project: String, query: String) -> String {
        json(["t": "chatSearch", "project": project, "query": query])
    }
    static func resumeSession(project: String, provider: String, sessionId: String, title: String) -> String {
        json(["t": "resumeSession", "project": project, "provider": provider,
              "sessionId": sessionId, "title": title])
    }
    static func listDir(project: String, dir: String) -> String {
        json(["t": "listDir", "project": project, "dir": dir])
    }
    static func locatePath(project: String, path: String) -> String {
        json(["t": "locatePath", "project": project, "path": path])
    }
    /// `whenDone` lets the agents it would end finish first, only when `features`
    /// has "closeWhenDone"; the same for the other tabs below.
    static func closeTerminal(project: String, id: String, whenDone: Bool = false) -> String {
        json(close("closeTerminal", project: project, id: id, whenDone: whenDone))
    }
    private static func close(_ t: String, project: String, id: String, whenDone: Bool) -> [String: Any] {
        var o: [String: Any] = ["t": t, "project": project, "id": id]
        if whenDone { o["whenDone"] = true }
        return o
    }
    /// Takes back a close that waits; only when `features` has "closeWhenDone".
    static func keepTerminal(project: String, id: String) -> String {
        json(["t": "keepTerminal", "project": project, "id": id])
    }
    static func renameTerminal(project: String, id: String, label: String) -> String {
        json(["t": "renameTerminal", "project": project, "id": id, "label": label])
    }
    static func pinTerminal(project: String, id: String) -> String {
        json(["t": "pinTerminal", "project": project, "id": id])
    }
    /// Brings lpm forward on the Mac with the tab selected. Only for a Mac whose
    /// `features` has "revealTab".
    static func revealTerminal(project: String, id: String) -> String {
        json(["t": "revealTerminal", "project": project, "id": id])
    }
    /// Runs an ended terminal again in its tab. Only for a Mac whose `features`
    /// has "restartTerminal".
    static func restartTerminal(project: String, id: String) -> String {
        json(["t": "restartTerminal", "project": project, "id": id])
    }
    /// Restart the agent running in a tab: it's stopped once its turn is over and its
    /// chat goes on in the tab. A Mac whose `features` has "restartAgent".
    static func restartAgent(project: String, id: String) -> String {
        json(["t": "restartTerminal", "project": project, "id": id, "running": true])
    }
    /// The tab menu's fork / title / close-others. Only for a Mac whose `features`
    /// has "tabMenu". With `at`, a Claude conversation's entry: the fork ends with its turn.
    static func forkTerminal(project: String, id: String, at: String? = nil) -> String {
        fork("forkTerminal", project: project, id: id, at: at)
    }
    private static func fork(_ t: String, project: String, id: String, at: String?) -> String {
        var o: [String: Any] = ["t": t, "project": project, "id": id]
        if let at { o["at"] = at }
        return json(o)
    }
    /// A tab to another project on the Mac, only when `features` has "moveTab".
    static func moveTerminal(project: String, id: String, to: String) -> String {
        json(["t": "moveTerminal", "project": project, "id": id, "to": to])
    }
    static func forkTerminalCopy(project: String, id: String, at: String? = nil) -> String {
        fork("forkTerminalCopy", project: project, id: id, at: at)
    }
    /// A tab's conversation continued by another agent, through session memory;
    /// only when `features` has "continueInAgent".
    static func continueInAgent(project: String, id: String, agent: String) -> String {
        json(["t": "continueInAgent", "project": project, "id": id, "agent": agent])
    }
    static func titleTerminal(project: String, id: String) -> String {
        json(["t": "titleTerminal", "project": project, "id": id])
    }
    static func closeOtherTerminals(project: String, id: String, whenDone: Bool = false) -> String {
        json(close("closeOtherTerminals", project: project, id: id, whenDone: whenDone))
    }
    /// Continue a Claude tab's conversation on another account; only when
    /// `features` has "tabAccount".
    static func switchTerminalAccount(project: String, id: String, account: String) -> String {
        json(["t": "switchTerminalAccount", "project": project, "id": id, "account": account])
    }
    static func dismissLimitStop(project: String, id: String) -> String {
        json(["t": "dismissLimitStop", "project": project, "id": id])
    }
    /// Carry a stopped Claude tab on with its `limitStop.switchTo`, or once its limit
    /// resets; only when `features` has "limitWays".
    static func continueWithModel(project: String, id: String) -> String {
        json(["t": "continueWithModel", "project": project, "id": id])
    }
    /// `all`: in every tab the same limit stopped, too.
    static func continueAtReset(project: String, id: String, all: Bool = false) -> String {
        var o: [String: Any] = ["t": "continueAtReset", "project": project, "id": id]
        if all { o["all"] = true }
        return json(o)
    }
    static func reorderTerminals(project: String, order: [String]) -> String {
        json(["t": "reorderTerminals", "project": project, "order": order])
    }
    static func duplicate(name: String, options: DuplicateOptions, reqId: String) -> String {
        let trim = { (s: String) in s.trimmingCharacters(in: .whitespacesAndNewlines) }
        var obj: [String: Any] = [
            "t": "duplicate",
            "name": name,
            "reqId": reqId,
            "count": options.count,
            "labels": options.labels.prefix(options.count).map(trim),
            "abouts": options.abouts.prefix(options.count).map(trim),
            "excludeUncommitted": options.excludeUncommitted,
            "reinstallDeps": options.reinstallDeps,
            "pullLatest": options.pullLatest,
            "groupName": trim(options.groupName),
            "runMode": options.runMode.rawValue,
        ]
        switch options.runMode {
        case .action: obj["action"] = options.actionName
        case .command: obj["command"] = trim(options.command)
        case .none: break
        }
        if options.runMode != .none {
            let p = trim(options.prompt)
            if options.promptEach {
                obj["prompts"] = options.prompts.prefix(options.count).map(trim)
            } else if !p.isEmpty {
                obj["prompt"] = p
            }
        }
        return json(obj)
    }
    static func duplicateDefaults() -> String { json(["t": "duplicateDefaults"]) }
    /// `keepsBranch` only for a worktree whose `onlyHere` names its branch.
    static func remove(name: String, keepsBranch: Bool) -> String {
        keepsBranch ? json(["t": "remove", "name": name, "keepBranch": true]) : json(["t": "remove", "name": name])
    }
    /// `copySetupOutput`, `stopCopySetup`, `copyMerge` and `copyMergeInto`.
    static func copyWork(_ verb: String, project: String) -> String { json(["t": verb, "project": project]) }
    /// Several copies in one go, to a Mac that names the merged ones.
    static func remove(names: [String]) -> String { json(["t": "remove", "names": names]) }
    static func mergedCopies(fresh: String?) -> String {
        var o: [String: Any] = ["t": "mergedCopies"]
        if let fresh { o["fresh"] = fresh }
        return json(o)
    }
    /// Rename a project's display label. An empty `name` clears it (falls back to
    /// the project id).
    static func renameProject(project: String, name: String) -> String {
        json(["t": "renameProject", "project": project, "name": name])
    }
    /// Set a project's About; empty clears it.
    static func setProjectAbout(project: String, about: String) -> String {
        json(["t": "setProjectAbout", "project": project, "about": about])
    }
    /// Give every copy of a project its own ports, `step` apart, or put them all
    /// back on the original's (nil). `project` may be the original or any copy.
    static func setCopyPorts(project: String, step: Int?) -> String {
        json(["t": "setCopyPorts", "project": project, "step": step ?? NSNull()])
    }
    /// The scripts a project's copies run. `project` may be the original or any copy.
    static func copyScripts(project: String) -> String {
        json(["t": "copyScripts", "project": project])
    }
    /// Save both scripts; an empty one runs nothing, the repo's included.
    static func setCopyScripts(project: String, setup: String, cleanup: String) -> String {
        json(["t": "setCopyScripts", "project": project, "setup": setup, "cleanup": cleanup])
    }
    /// Let the scripts in the repo's .lpm.yml run, as they were shown; "" for one
    /// that isn't held.
    static func allowCopyScripts(project: String, setup: String, cleanup: String) -> String {
        json(["t": "allowCopyScripts", "project": project, "setup": setup, "cleanup": cleanup])
    }
    /// A project file's text, for the unchanged lines a diff leaves out.
    static func readFile(project: String, path: String) -> String {
        json(["t": "readFile", "project": project, "path": path])
    }
    /// Ask for a link's site icon; the Mac fetches it, or reads its cache.
    static func linkIcon(url: String) -> String {
        json(["t": "linkIcon", "url": url])
    }
    /// Set a duplicate's work status; a nil `status` clears it.
    static func setWorkStatus(project: String, status: WorkStatusInput?) -> String {
        json(["t": "setWorkStatus", "project": project, "status": status?.wire ?? NSNull()])
    }
    /// Set a project's own auto pull choice; a nil `value` follows the default.
    static func setAutoPull(project: String, value: Bool?) -> String {
        json(["t": "setAutoPull", "project": project, "value": value ?? NSNull()])
    }
    static func claudeAccounts() -> String { json(["t": "claudeAccounts"]) }
    /// Set a project's Claude account, first confirming `confirm` as the person's own
    /// and letting the organizations' accounts in `allow` take turns, only for a Mac
    /// whose `features` has "allowClaudeAccount".
    static func setClaudeAccount(project: String, choice: ClaudeAccountChoice, confirm: [String], allow: [String]) -> String {
        var o: [String: Any] = ["t": "setClaudeAccount", "project": project, "choice": choice.wire]
        if !confirm.isEmpty { o["confirm"] = confirm }
        if !allow.isEmpty { o["allow"] = allow }
        return json(o)
    }
    static func codexAccounts() -> String { json(["t": "codexAccounts"]) }
    /// Set a project's Codex account; nil follows its parent.
    static func setCodexAccount(project: String, account: String?) -> String {
        json(["t": "setCodexAccount", "project": project, "account": account ?? NSNull()])
    }
    static func sidebarCreateFolder(name: String) -> String {
        json(["t": "sidebarCreateFolder", "name": name])
    }
    /// Two folders can share a name, so the id says which; an older Mac reads only the name.
    static func sidebarRenameFolder(id: String, name: String, newName: String) -> String {
        json(["t": "sidebarRenameFolder", "id": id, "name": name, "newName": newName])
    }
    static func sidebarDeleteFolder(id: String, name: String) -> String {
        json(["t": "sidebarDeleteFolder", "id": id, "name": name])
    }
    /// Move a project into a folder, or out to the top level when `folder` is nil.
    /// Without an id the folder goes by name and is created if absent.
    static func sidebarMoveProject(project: String, folder: String?, folderId: String? = nil) -> String {
        var obj: [String: Any] = ["t": "sidebarMoveProject", "project": project]
        if let folder, !folder.isEmpty { obj["folder"] = folder }
        if let folderId { obj["folderId"] = folderId }
        return json(obj)
    }
    static func sidebarPin(project: String, pinned: Bool) -> String {
        json(["t": "sidebarPin", "project": project, "pinned": pinned])
    }
    /// One byte range of any file for the preview sheet. A relative `path`
    /// resolves against `project`'s root; `reqId` routes the reply to its fetch.
    /// With `page`, `path` is a file beside that action page (its `files` token);
    /// with `git`, one version of a changed picture (`ChangedPicture.wire`).
    static func fileChunk(reqId: String, project: String, path: String, offset: Int64, length: Int64,
                          page: String? = nil, git: [String: Any]? = nil) -> String {
        var o: [String: Any] = ["t": "fileChunk", "reqId": reqId, "project": project, "path": path,
                                "offset": offset, "length": length]
        if let page { o["page"] = page }
        if let git { o["git"] = git }
        return json(o)
    }
    static func start(name: String, profile: String = "") -> String {
        json(["t": "start", "name": name, "profile": profile])
    }
    static func stop(name: String) -> String { json(["t": "stop", "name": name]) }
    static func toggleService(name: String, service: String) -> String {
        json(["t": "toggleService", "name": name, "service": service])
    }
    /// Stop a service's process if it still runs and start it again; also brings
    /// back one that ended. Only for a Mac whose `features` has "serviceRestart".
    static func restartService(name: String, service: String) -> String {
        json(["t": "restartService", "name": name, "service": service])
    }
    /// Stop one service whatever its state; never starts one that ended.
    static func stopService(name: String, service: String) -> String {
        json(["t": "stopService", "name": name, "service": service])
    }
    /// Leave a crashed service down instead of starting it again. Only for one
    /// whose info says it is `restarting`.
    static func stopRestarting(name: String, service: String) -> String {
        json(["t": "stopRestarting", "name": name, "service": service])
    }
    static func ping() -> String { json(["t": "ping"]) }
    /// Register (or refresh) this device's push identity. `key` is the base64
    /// AES-256 push key shared with the notification extension.
    static func apnsToken(token: String, env: String, key: String,
                          notifyWaiting: Bool, notifyDone: Bool, notifyError: Bool,
                          notifyAutomationStarted: Bool, notifyAutomationDone: Bool,
                          notifyAutomationError: Bool, notifyWeeklyRecap: Bool, notifyCi: Bool,
                          notifyDisk: Bool, notifyCount: Bool, notifyProjects: [String: String] = [:]) -> String {
        var notify: [String: Any] = ["waiting": notifyWaiting, "done": notifyDone, "error": notifyError,
                                     "automationStarted": notifyAutomationStarted,
                                     "automationDone": notifyAutomationDone,
                                     "automationError": notifyAutomationError,
                                     "weeklyRecap": notifyWeeklyRecap,
                                     "ci": notifyCi,
                                     "disk": notifyDisk,
                                     "count": notifyCount,
                                     // This app shows `lpm generate` and `lpm signin`
                                     // requests, and people asking into a shared tab;
                                     // the Mac sends them only with `waiting` on.
                                     "generate": true,
                                     "signin": true,
                                     "share": true]
        // Only the projects heard less about; the rest hear everything.
        if !notifyProjects.isEmpty { notify["projects"] = notifyProjects }
        return json(["t": "apnsToken", "token": token, "env": env, "key": key, "notify": notify])
    }

    /// The dialog a waiting agent's terminal shows. Only for a Mac whose
    /// `features` has "agentDialog".
    /// With `start`, also what the screen asks while nothing waits there: the
    /// question an agent asks before it starts. Only for a Mac whose `features` has
    /// "agentDialogStart".
    static func agentDialog(project: String, terminalId: String, start: Bool = false) -> String {
        var o: [String: Any] = ["t": "agentDialog", "project": project, "terminalId": terminalId, "aside": true]
        if start { o["start"] = true }
        return json(o)
    }

    /// An action's popup page and data. `fresh` runs its commands again. Only for a
    /// Mac whose `features` has "actionPopup".
    static func actionPopup(project: String, action: String, fresh: Bool) -> String {
        var o: [String: Any] = ["t": "actionPopup", "project": project, "action": action]
        if fresh { o["fresh"] = true }
        return json(o)
    }

    /// An action's app page and data, made like a popup's. Only for a Mac whose
    /// `features` has "actionApp".
    static func actionApp(project: String, action: String, fresh: Bool) -> String {
        var o: [String: Any] = ["t": "actionApp", "project": project, "action": action]
        if fresh { o["fresh"] = true }
        return json(o)
    }

    /// Pick one of a dialog's options, naming the report and the dialog it was
    /// picked from, so the Mac types it only while both still stand.
    static func pickAgentDialog(_ read: AgentDialogRead, option: String, reqId: String) -> String {
        var o: [String: Any] = ["t": "answerAgent", "project": read.project, "terminalId": read.terminalId,
                                "action": "pick", "option": option, "dialog": read.dialog?.id ?? "", "reqId": reqId]
        name(read, in: &o)
        return json(o)
    }

    /// The report an answer is for, or, for a read no report stands for, the
    /// question asked before the agent starts.
    private static func name(_ read: AgentDialogRead, in o: inout [String: Any]) {
        if read.key.isEmpty {
            o["start"] = true
        } else {
            o["key"] = read.key
            o["ts"] = read.ts
        }
    }

    /// Work a question form the way its keys do — a tab, the next question, the
    /// highlight, the note, cancel — naming the report and the dialog it was done
    /// on. Only for a Mac whose `features` has "agentDialogForm".
    static func actOnAgentDialog(_ read: AgentDialogRead, form: AgentDialogFormAction, reqId: String) -> String {
        var o: [String: Any] = ["t": "answerAgent", "project": read.project, "terminalId": read.terminalId,
                                "action": "form", "form": form.wire, "dialog": read.dialog?.id ?? "",
                                "reqId": reqId]
        name(read, in: &o)
        return json(o)
    }

    /// Fill in an MCP server's form the way its keys do, or send it, naming the
    /// report and the form it was done on. Only for a Mac whose `features` has
    /// "agentDialogMcpForm".
    static func actOnMcpForm(_ read: AgentDialogRead, _ action: McpFormAction, reqId: String) -> String {
        json(["t": "answerAgent", "project": read.project, "terminalId": read.terminalId,
              "key": read.key, "ts": read.ts, "action": "mcpForm", "mcpForm": action.wire,
              "dialog": read.dialog?.id ?? "", "reqId": reqId])
    }

    /// Answer with `text` in the text box `option` names, sent with a yes when
    /// `approve` (a box that approves). Only for a Mac whose `features` has
    /// "agentDialogInput".
    static func writeAgentDialog(_ read: AgentDialogRead, option: String, text: String, approve: Bool,
                                 reqId: String) -> String {
        var o: [String: Any] = ["t": "answerAgent", "project": read.project, "terminalId": read.terminalId,
                                "action": "input", "option": option, "dialog": read.dialog?.id ?? "",
                                "text": text, "reqId": reqId]
        name(read, in: &o)
        if approve { o["approve"] = true }
        return json(o)
    }

    /// Have Claude Code go back to before a prompt, passing `skip` later prompts
    /// that read the same; `code` restores its files too, and `stop` stops a turn
    /// under way first instead of refusing. Only for a Mac whose `features` has
    /// "rewindAgent".
    static func rewindAgent(project: String, terminalId: String, item: String, prompt: String, skip: Int,
                            code: Bool, stop: Bool = false, checkpoint: String? = nil, paths: [String] = [],
                            whole: Bool = false, reqId: String) -> String {
        var o: [String: Any] = ["t": "rewindAgent", "project": project, "terminalId": terminalId, "item": item,
                                "prompt": prompt, "skip": skip, "restore": code ? "both" : "conversation",
                                "reqId": reqId]
        if stop { o["stop"] = true }
        // lpm puts the files back from the turn's checkpoint, every one with `whole`, else
        // what the chat changed since; Claude only the conversation.
        if code, let checkpoint {
            o["checkpoint"] = checkpoint
            o["paths"] = paths
            o["whole"] = whole
        }
        return json(o)
    }

    /// Stop an agent from its chat; a Claude stopped before it answers `prompt` hands it
    /// back, and the reply's `back` says it did. Only for a Mac whose `features` has
    /// "stopAgent".
    static func stopAgent(project: String, terminalId: String, prompt: String, reqId: String) -> String {
        json(["t": "stopAgent", "project": project, "terminalId": terminalId, "prompt": prompt, "reqId": reqId])
    }

    /// Take `queued[at]` out of what waits for Claude Code's next step; `queued` is every
    /// message this phone has waiting on the tab, oldest first. Only for a Mac whose
    /// `features` has "takeBack".
    static func takeBack(project: String, terminalId: String, queued: [String], at: Int, reqId: String) -> String {
        json(["t": "takeBack", "project": project, "terminalId": terminalId, "queued": queued, "at": at,
              "reqId": reqId])
    }

    /// Switch a tab's Claude Code to a permission mode. Only for a Mac whose `features`
    /// has "agentMode".
    static func setAgentMode(project: String, terminalId: String, mode: String, reqId: String) -> String {
        json(["t": "setAgentMode", "project": project, "terminalId": terminalId, "mode": mode, "reqId": reqId])
    }

    /// What a chat's agent runs on, with the models and levels it can be switched to. Only
    /// for a Mac whose `features` has "chatModel", as is the one after it.
    static func chatModel(project: String, terminalId: String, reqId: String) -> String {
        json(["t": "chatModel", "project": project, "terminalId": terminalId, "reqId": reqId])
    }
    /// Switch a chat's agent to a model or a level, the other empty.
    static func setChatModel(project: String, terminalId: String, model: String, effort: String, reqId: String) -> String {
        json(["t": "setChatModel", "project": project, "terminalId": terminalId, "model": model, "effort": effort,
              "reqId": reqId])
    }

    /// The turns a tab's agent took that lpm can undo, newest first. Only for a Mac
    /// whose `features` has "undoTurn", as are the three after it.
    static func undoTurns(terminalId: String, reqId: String) -> String {
        json(["t": "undoTurns", "terminalId": terminalId, "reqId": reqId])
    }

    /// What undoing the turn from `checkpoint` would do or, with `since`, rewinding its chat
    /// to before it; `paths`, whether lpm keeps those files.
    static func undoTurnPlan(checkpoint: String, paths: [String] = [], since: Bool = false,
                             reqId: String) -> String {
        var o: [String: Any] = ["t": "undoTurnPlan", "checkpoint": checkpoint, "reqId": reqId]
        if !paths.isEmpty { o["paths"] = paths }
        if since { o["since"] = true }
        return json(o)
    }

    /// Takes back the turn's changes, or with `whole` puts every file back as it was before it.
    static func undoTurn(terminalId: String, checkpoint: String, whole: Bool, reqId: String) -> String {
        json(["t": "undoTurn", "terminalId": terminalId, "checkpoint": checkpoint, "whole": whole, "reqId": reqId])
    }

    /// What undoing the turn's changes to one file would do, `path` as its edits name it.
    /// Only for a Mac whose `features` has "undoFile", as is the one after it.
    static func undoFilePlan(terminalId: String, checkpoint: String, path: String, reqId: String) -> String {
        json(["t": "undoFilePlan", "terminalId": terminalId, "checkpoint": checkpoint, "path": path, "reqId": reqId])
    }

    /// Takes back only what the turn changed in that file.
    static func undoFile(terminalId: String, checkpoint: String, path: String, reqId: String) -> String {
        json(["t": "undoFile", "terminalId": terminalId, "checkpoint": checkpoint, "path": path, "reqId": reqId])
    }

    /// The files back as they were before an undo, from the copy its reply named.
    static func undoTurnRedo(terminalId: String, undo: String, reqId: String) -> String {
        json(["t": "undoTurnRedo", "terminalId": terminalId, "undo": undo, "reqId": reqId])
    }

    /// Read what Claude Code's /status says in a tab. Only for a Mac whose
    /// `features` has "agentStatus".
    static func agentStatus(project: String, terminalId: String, reqId: String) -> String {
        json(["t": "agentStatus", "project": project, "terminalId": terminalId, "reqId": reqId])
    }

    /// Answer the agent a notification is about, naming the report it answers.
    /// Only for a Mac whose `features` has "answerAgent".
    static func answerAgent(_ answer: AgentAnswer, reqId: String) -> String {
        var frame: [String: Any] = ["t": "answerAgent", "project": answer.project,
                                    "terminalId": answer.terminalId, "key": answer.key,
                                    "ts": answer.ts, "action": answer.action.rawValue, "reqId": reqId]
        if let text = answer.text { frame["text"] = text }
        if let dialog = answer.dialog { frame["dialog"] = dialog }
        if let option = answer.option { frame["option"] = option }
        return json(frame)
    }
    /// Live updates on or off for this phone, naming the Live Activity's own push
    /// token, the push-to-start token, or that the activity was swiped away. Only
    /// for a Mac whose `features` has "liveActivity"; the last two only when it
    /// also has "liveActivityStart".
    static func liveActivity(on: Bool, token: String?, startToken: String? = nil, dismissed: Bool = false,
                             env: String) -> String {
        var frame: [String: Any] = ["t": "liveActivity", "on": on]
        guard on, token != nil || startToken != nil || dismissed else { return json(frame) }
        if let token { frame["token"] = token }
        if let startToken { frame["startToken"] = startToken }
        if dismissed { frame["dismissed"] = true }
        frame["env"] = env
        return json(frame)
    }

    // MARK: git review

    static func git(project: String) -> String { json(["t": "git", "project": project]) }
    static func gitDiff(project: String, path: String) -> String {
        json(["t": "gitDiff", "project": project, "path": path])
    }
    static func gitDiffs(project: String, paths: [String]) -> String {
        json(["t": "gitDiffs", "project": project, "paths": paths])
    }
    static func gitCommit(project: String, message: String, files: [String], picks: [CommitPick] = [],
                          skipHooks: Bool = false) -> String {
        var frame = pickFields(["t": "gitCommit", "project": project, "message": message, "files": files], picks)
        if skipHooks { frame["skipHooks"] = true }
        return json(frame)
    }
    static func gitPush(project: String) -> String { json(["t": "gitPush", "project": project]) }
    static func gitGenMessage(project: String, files: [String], picks: [CommitPick] = [],
                              retry: AIRetry? = nil) -> String {
        json(aiRetryFields(pickFields(["t": "gitGenMessage", "project": project, "files": files], picks), retry))
    }
    static func gitGenPr(project: String, retry: AIRetry? = nil) -> String {
        json(aiRetryFields(["t": "gitGenPr", "project": project], retry))
    }
    /// A run sent again after a limit: the account, agent or Claude model it
    /// runs on instead.
    private static func aiRetryFields(_ frame: [String: Any], _ retry: AIRetry?) -> [String: Any] {
        var frame = frame
        if let account = retry?.account { frame["account"] = account }
        if let agent = retry?.agent { frame["agent"] = agent }
        if let model = retry?.model { frame["model"] = model }
        return frame
    }
    static func gitCreatePr(project: String, title: String, body: String, draft: Bool, closeIssue: Bool?) -> String {
        var o: [String: Any] = ["t": "gitCreatePr", "project": project, "title": title, "body": body]
        if draft { o["draft"] = true }
        if let closeIssue { o["closeIssue"] = closeIssue }
        return json(o)
    }
    static func gitPull(project: String) -> String { json(["t": "gitPull", "project": project]) }
    static func gitFetch(project: String) -> String { json(["t": "gitFetch", "project": project]) }
    static func gitAutoPullUndo(project: String) -> String { json(["t": "gitAutoPullUndo", "project": project]) }
    static func gitBranches(project: String) -> String { json(["t": "gitBranches", "project": project]) }
    static func gitHistory(project: String, skip: Int, limit: Int) -> String {
        json(["t": "gitHistory", "project": project, "skip": skip, "limit": limit])
    }
    static func gitHistorySearch(project: String, query: String) -> String {
        json(["t": "gitHistorySearch", "project": project, "query": query])
    }
    static func gitBranchPulls(project: String) -> String { json(["t": "gitBranchPulls", "project": project]) }
    // MARK: CI (a Mac whose `features` has "gitChecks")
    static func gitChecks(project: String) -> String { json(["t": "gitChecks", "project": project]) }
    static func gitMergePr(project: String, number: Int, method: String, head: String, deleteBranch: Bool,
                           bypass: Bool = false) -> String {
        var frame: [String: Any] = ["t": "gitMergePr", "project": project, "number": number, "method": method,
                                    "head": head, "deleteBranch": deleteBranch]
        if bypass { frame["bypass"] = true }
        return json(frame)
    }
    /// Only for a Mac whose `features` has "gitMergeWhenReady".
    static func gitMergePrWhenReady(project: String, watch: GitMergeWatch) -> String {
        json(["t": "gitMergePrWhenReady", "project": project, "number": watch.number, "title": watch.title,
              "method": watch.method.rawValue, "deleteBranch": watch.deleteBranch, "bypass": watch.bypass])
    }
    static func gitMergePrCancel(project: String) -> String {
        json(["t": "gitMergePrCancel", "project": project])
    }
    static func gitChecksRerun(project: String, runIds: [String]) -> String {
        json(["t": "gitChecksRerun", "project": project, "runIds": runIds])
    }
    /// Keep fixing until green on (naming the fixing agent) or off; a Mac whose
    /// `features` has "ciFixLoop".
    static func ciFixLoop(project: String, on: Bool, agent: String) -> String {
        on ? json(["t": "ciFixLoop", "project": project, "on": true, "agent": agent])
            : json(["t": "ciFixLoop", "project": project, "on": false])
    }
    /// A Mac whose `features` has "gitCommitChecks".
    static func gitCommitChecks(project: String) -> String { json(["t": "gitCommitChecks", "project": project]) }
    static func gitCommitFiles(project: String, hash: String) -> String {
        json(["t": "gitCommitFiles", "project": project, "hash": hash])
    }
    static func gitCommitPatch(project: String, hash: String, path: String, oldPath: String?) -> String {
        var obj: [String: Any] = ["t": "gitCommitPatch", "project": project, "hash": hash, "path": path]
        if let oldPath, !oldPath.isEmpty { obj["oldPath"] = oldPath }
        return json(obj)
    }
    static func gitCheckout(project: String, branch: String, remote: String) -> String {
        json(["t": "gitCheckout", "project": project, "branch": branch, "remote": remote])
    }
    static func gitCreateBranch(project: String, name: String, issue: Int?) -> String {
        var o: [String: Any] = ["t": "gitCreateBranch", "project": project, "name": name]
        if let issue { o["issue"] = issue }
        return json(o)
    }
    static func gitDiscardAll(project: String) -> String { json(["t": "gitDiscardAll", "project": project]) }
    /// Discard the changes to `paths` only. Only for a Mac whose `features` has "gitDiscardFiles".
    static func gitDiscardFiles(project: String, paths: [String]) -> String {
        json(["t": "gitDiscardFiles", "project": project, "paths": paths])
    }
    /// Only for a Mac whose `features` has "gitConflicts", as the five below.
    static func gitMergeResolve(project: String) -> String { json(["t": "gitMergeResolve", "project": project]) }
    static func gitMergeStop(project: String) -> String { json(["t": "gitMergeStop", "project": project]) }
    static func gitMergeAbort(project: String) -> String { json(["t": "gitMergeAbort", "project": project]) }
    static func gitMergeContinue(project: String) -> String { json(["t": "gitMergeContinue", "project": project]) }
    static func gitConflictTake(project: String, path: String, side: String) -> String {
        json(["t": "gitConflictTake", "project": project, "path": path, "side": side])
    }
    static func gitConflictResolved(project: String, path: String) -> String {
        json(["t": "gitConflictResolved", "project": project, "path": path])
    }
    static func gitRestoreDiscarded(project: String, id: String) -> String {
        json(["t": "gitRestoreDiscarded", "project": project, "id": id])
    }
    static func gitAuto(project: String, kind: String, nonce: String) -> String {
        json(["t": "gitAuto", "project": project, "kind": kind, "nonce": nonce])
    }
    static func gitAutoState(project: String) -> String { json(["t": "gitAutoState", "project": project]) }
    static func gitAutoCancel(project: String) -> String { json(["t": "gitAutoCancel", "project": project]) }
    static func gitAutoSwitchBase(project: String, base: String) -> String {
        json(["t": "gitAutoSwitchBase", "project": project, "base": base])
    }
    static func gitWatch(project: String) -> String { json(["t": "gitWatch", "project": project]) }

    // MARK: updating lpm on the Mac

    static func updateCheck(force: Bool = false) -> String {
        json(force ? ["t": "updateCheck", "force": true] : ["t": "updateCheck"])
    }
    static func updateInstall() -> String { json(["t": "updateInstall"]) }
    static func updateCancel() -> String { json(["t": "updateCancel"]) }
    static func updateSchedule() -> String { json(["t": "updateSchedule"]) }
    static func updateUnschedule() -> String { json(["t": "updateUnschedule"]) }

    // MARK: keep awake (a Mac whose `features` has "keepAwake")

    static func keepAwake() -> String { json(["t": "keepAwake"]) }
    static func keepAwakeSet(mode: String, minutes: Int?) -> String {
        var o: [String: Any] = ["t": "keepAwakeSet", "mode": mode]
        if let minutes { o["minutes"] = minutes }
        return json(o)
    }

    // MARK: run after (a Mac whose `features` has "runAfter")

    static func runAfterList() -> String { json(["t": "runAfterList"]) }
    static func runAfterOptions(project: String, action: String) -> String {
        json(["t": "runAfterOptions", "project": project, "action": action])
    }
    static func runAfterArm(_ wait: RunAfterWait) -> String {
        json(wait.wire.merging(["t": "runAfterArm"]) { $1 })
    }
    static func runAfterCancel(project: String, action: String) -> String {
        json(["t": "runAfterCancel", "project": project, "action": action])
    }

    // MARK: tell me when it finishes (a Mac whose `features` has "tellWhen")

    static func tellWhen(project: String, terminal: String, run: String) -> String {
        json(["t": "tellWhen", "project": project, "terminal": terminal, "run": run])
    }
    static func tellWhen(project: String, runId: String, label: String) -> String {
        json(["t": "tellWhen", "project": project, "runId": runId, "label": label])
    }
    static func tellWhenCancel(terminal: String) -> String { json(["t": "tellWhenCancel", "terminal": terminal]) }
    static func tellWhenCancel(runId: String) -> String { json(["t": "tellWhenCancel", "runId": runId]) }
    static func tellWhenList() -> String { json(["t": "tellWhenList"]) }

    // MARK: to-dos (a Mac whose `features` has "todos")

    static func todos() -> String { json(["t": "todos"]) }
    /// `pictures` are those of the project's note the to-do is made from; the Mac puts them under `text`.
    static func todoAdd(project: String, text: String, nextOn: String, pictures: [NoteAttachment] = []) -> String {
        var o: [String: Any] = ["t": "todoAdd", "project": project, "text": text]
        if !nextOn.isEmpty { o["nextOn"] = nextOn }
        if !pictures.isEmpty { o["pictures"] = pictures.map { ["hash": $0.hash, "mimeType": $0.mimeType] } }
        return json(o)
    }
    static func todoUpdate(id: String, status: String) -> String {
        json(["t": "todoUpdate", "id": id, "status": status])
    }
    static func todoUpdate(id: String, project: String) -> String {
        json(["t": "todoUpdate", "id": id, "project": project])
    }
    static func todoUpdate(id: String, nextOn: String) -> String {
        json(["t": "todoUpdate", "id": id, "nextOn": nextOn])
    }
    static func todoMove(id: String, before: String?, after: String?) -> String {
        var o: [String: Any] = ["t": "todoMove", "id": id]
        if let before { o["before"] = before }
        if let after { o["after"] = after }
        return json(o)
    }
    static func todoRemove(id: String) -> String { json(["t": "todoRemove", "id": id]) }
    /// What the run of a to-do to review left, for a Mac whose `features` has "todoResult".
    static func todoResult(id: String) -> String { json(["t": "todoResult", "id": id]) }

    // MARK: queued prompts (a Mac whose `features` has "queuedPrompts")

    static func queued() -> String { json(["t": "queued"]) }
    static func queuePrompt(project: String, terminalId: String, text: String, todo: String? = nil,
                            at: Double? = nil, draft: String? = nil) -> String {
        var o: [String: Any] = ["t": "queuePrompt", "project": project, "terminalId": terminalId, "text": text]
        if let todo { o["todo"] = todo }
        if let at { o["at"] = Int64(at) }
        if let draft { o["draft"] = draft }
        return json(o)
    }
    /// One kept while the Mac was away: `tabKey` finds its tab after a restart, and `id`
    /// has a prompt sent twice taken once.
    static func queuePrompt(_ prompt: KeptPrompt, reqId: String) -> String {
        var o: [String: Any] = ["t": "queuePrompt", "project": prompt.project, "terminalId": prompt.terminal,
                                "text": prompt.text, "tabKey": prompt.tab, "id": prompt.id.uuidString, "reqId": reqId]
        if let draft = prompt.draft { o["draft"] = draft }
        return json(o)
    }
    static func queuedSendNow(id: String) -> String { json(["t": "queuedSendNow", "id": id]) }
    static func queuedRemove(id: String) -> String { json(["t": "queuedRemove", "id": id]) }
    static func queuedResume(tabKey: String) -> String { json(["t": "queuedResume", "tabKey": tabKey]) }
    static func todoRun(id: String, agent: String, place: String) -> String {
        json(["t": "todoRun", "id": id, "agent": agent, "where": place])
    }

    static func todoRun(id: String, agent: String, tab: String) -> String {
        json(["t": "todoRun", "id": id, "agent": agent, "tab": tab])
    }

    /// For a tab that's open: the Mac puts it in the tab's prompt box, or with
    /// `send` hands it to the tab's agent.
    static func todoRun(id: String, openTab: String, send: Bool) -> String {
        json(["t": "todoRun", "id": id, "where": "tab", "tab": openTab, "send": send])
    }

    // MARK: freeing disk space (a Mac whose `features` has "diskClean")

    static func disk() -> String { json(["t": "disk"]) }
    static func diskClean() -> String { json(["t": "diskClean"]) }

    // MARK: lock or sleep (a Mac whose `features` has "power")

    static func power() -> String { json(["t": "power"]) }
    static func lockScreen() -> String { json(["t": "lockScreen"]) }
    static func sleepNow() -> String { json(["t": "sleepNow"]) }
    static func sleepWhenIdle(_ on: Bool) -> String { json(["t": "sleepWhenIdle", "on": on]) }

    // MARK: lpm's login helper (the port a Mac's `ready` names as `launcher`)

    static func launchLpm() -> String { json(["t": "launchLpm"]) }
    static func gitUnwatch(project: String) -> String { json(["t": "gitUnwatch", "project": project]) }

    // MARK: composer parity (AI actions, transform, service logs, rich history)

    static func composerActions() -> String { json(["t": "composerActions"]) }
    static func composerDraft(id: String, text: String) -> String {
        json(["t": "composerDraft", "id": id, "text": text])
    }
    static func transform(reqId: String, project: String, instruction: String,
                          text: String, variants: Int) -> String {
        json(["t": "transform", "reqId": reqId, "project": project,
              "instruction": instruction, "text": text, "variants": variants])
    }
    static func services(project: String) -> String { json(["t": "services", "project": project]) }
    static func serviceLogs(project: String, paneIndex: Int, lines: Int) -> String {
        json(["t": "serviceLogs", "project": project, "paneIndex": paneIndex, "lines": lines])
    }
    static func serviceLogsWatch(project: String, paneIndex: Int, watch: Bool) -> String {
        json(["t": watch ? "serviceLogsWatch" : "serviceLogsUnwatch", "project": project, "paneIndex": paneIndex])
    }
    static func historyQuery(project: String?, search: String?, favoritesOnly: Bool,
                             folder: String?, before: (at: Int, seq: Int, machine: String?)?) -> String {
        var obj: [String: Any] = ["t": "historyQuery"]
        if let project, !project.isEmpty { obj["project"] = project }
        if let search, !search.isEmpty { obj["search"] = search }
        if favoritesOnly { obj["favoritesOnly"] = true }
        if let folder, !folder.isEmpty { obj["folder"] = folder }
        if let before {
            var cursor: [String: Any] = ["at": before.at, "seq": before.seq]
            if let machine = before.machine { cursor["machine"] = machine }
            obj["before"] = cursor
        }
        return json(obj)
    }
    static func historySaveDraft(message: String, project: String?, id: String?,
                                 label: String?, images: [String: String]?, draft: String? = nil) -> String {
        var obj: [String: Any] = ["t": "historySaveDraft", "message": message]
        if let project, !project.isEmpty { obj["project"] = project }
        if let id, !id.isEmpty { obj["id"] = id }
        if let label, !label.isEmpty { obj["label"] = label }
        if let images, !images.isEmpty { obj["images"] = images }
        if let draft { obj["draft"] = draft }
        return json(obj)
    }
    /// `scope` says which sends of the prompt it's for: "project", or "all" of them.
    static func historyToggleFavorite(id: String, scope: String) -> String {
        json(["t": "historyToggleFavorite", "id": id, "scope": scope])
    }
    static func historySetFolder(id: String, folder: String?, scope: String) -> String {
        var obj: [String: Any] = ["t": "historySetFolder", "id": id, "scope": scope]
        if let folder, !folder.isEmpty { obj["folder"] = folder }
        return json(obj)
    }
    static func historyDelete(id: String, scope: String) -> String {
        json(["t": "historyDelete", "id": id, "scope": scope])
    }
    static func historyRestore(_ message: [String: Any]) -> String {
        json(["t": "historyRestore", "message": message])
    }
    static func historyFolders() -> String { json(["t": "historyFolders"]) }
    static func historyCreateFolder(name: String) -> String {
        json(["t": "historyCreateFolder", "name": name])
    }
    static func historyRenameFolder(id: String, name: String) -> String {
        json(["t": "historyRenameFolder", "id": id, "name": name])
    }
    static func historyDeleteFolder(id: String?, name: String?) -> String {
        var obj: [String: Any] = ["t": "historyDeleteFolder"]
        if let id, !id.isEmpty { obj["id"] = id }
        if let name, !name.isEmpty { obj["name"] = name }
        return json(obj)
    }

    // MARK: project creation / discovery + config editing

    /// List the folders under `path` for the Mac folder browser. An empty/`~` path
    /// resolves to $HOME on the Mac; else an absolute path.
    static func listDirs(path: String) -> String {
        json(["t": "listDirs", "path": path])
    }
    /// Make the folder `name` inside `path`; answers with the new folder's listing.
    static func makeDir(path: String, name: String) -> String {
        json(["t": "makeDir", "path": path, "name": name])
    }
    static func listSshHosts() -> String { json(["t": "listSshHosts"]) }
    /// The machines this Mac connects to (its Linux servers and other Macs).
    static func machines() -> String { json(["t": "machines"]) }
    /// Ask the Mac to have one of its machines arm a pairing code for this phone.
    static func machinePair(slug: String) -> String { json(["t": "machinePair", "slug": slug]) }
    /// Take the step a machine's `trouble` offered. No reply; `machines` pushes follow.
    static func machineStep(slug: String, step: String) -> String {
        json(["t": "machineStep", "slug": slug, "step": step])
    }
    /// Create a new empty project (or adopt an existing folder) rooted at `root`.
    static func createProject(name: String, root: String) -> String {
        json(["t": "createProject", "name": name, "root": root])
    }
    /// Create a project backed by an SSH host. `ssh` is the connection map
    /// (`host`, `user`, `port`, `key`, `dir`) the form built.
    static func createSshProject(name: String, ssh: [String: Any]) -> String {
        json(["t": "createSshProject", "name": name, "ssh": ssh])
    }
    /// Clone a git repo into a new project (slow — the reply arrives asynchronously
    /// after the clone finishes on the Mac).
    static func cloneProject(name: String, url: String, branch: String, destParent: String) -> String {
        json(["t": "cloneProject", "name": name, "url": url, "branch": branch, "destParent": destParent])
    }
    /// Read a config layer's raw YAML text for the editor. `layer` ∈ project|repo|global.
    static func readConfig(project: String, layer: String) -> String {
        json(["t": "readConfig", "project": project, "layer": layer])
    }
    /// Write a config layer's raw YAML text (comment-preserving round-trip).
    static func saveConfig(project: String, layer: String, content: String) -> String {
        json(["t": "saveConfig", "project": project, "layer": layer, "content": content])
    }
    /// Read one service's normalized mapping to seed the service form.
    static func serviceBody(project: String, key: String) -> String {
        json(["t": "serviceBody", "project": project, "key": key])
    }
    /// Read one action's normalized mapping (searching actions + terminals across
    /// layers) to seed the action form. `key` may be a composite `parent:child`.
    static func actionBody(project: String, key: String) -> String {
        json(["t": "actionBody", "project": project, "key": key])
    }
    /// Create or update a service. `previousKey` (when different) renames the entry
    /// and rewrites every reference to it. `payload` is the managed-fields map, and
    /// `profiles` every profile it is in afterwards; nil leaves them as they are.
    static func saveService(project: String, key: String, payload: [String: Any],
                            previousKey: String?, profiles: [String]? = nil) -> String {
        var obj: [String: Any] = ["t": "saveService", "project": project, "key": key, "payload": payload]
        if let previousKey, !previousKey.isEmpty { obj["previousKey"] = previousKey }
        if let profiles { obj["profiles"] = profiles }
        return json(obj)
    }
    static func deleteService(project: String, key: String) -> String {
        json(["t": "deleteService", "project": project, "key": key])
    }
    /// Create or update a profile (its ordered service list). `previousName` (when
    /// different) renames it.
    static func saveProfile(project: String, name: String, services: [String],
                            previousName: String?) -> String {
        var obj: [String: Any] = ["t": "saveProfile", "project": project, "name": name, "services": services]
        if let previousName, !previousName.isEmpty { obj["previousName"] = previousName }
        return json(obj)
    }
    static func deleteProfile(project: String, name: String) -> String {
        json(["t": "deleteProfile", "project": project, "name": name])
    }
    /// Create or update an action. `payload` is the full action mapping the form
    /// built; `previousKey` (when different) renames it, preserving `section`
    /// (actions|terminals).
    static func saveAction(project: String, key: String, payload: [String: Any],
                           previousKey: String?, section: String?) -> String {
        var obj: [String: Any] = ["t": "saveAction", "project": project, "key": key, "payload": payload]
        if let previousKey, !previousKey.isEmpty { obj["previousKey"] = previousKey }
        if let section, !section.isEmpty { obj["section"] = section }
        return json(obj)
    }
    static func deleteAction(project: String, key: String) -> String {
        json(["t": "deleteAction", "project": project, "key": key])
    }

    /// A `transform`/`historyQuery` reqId echoes back verbatim as a string or a
    /// number; normalize either to the string we sent so replies match requests.
    static func reqIdString(_ v: Any?) -> String {
        if let s = v as? String { return s }
        if let n = v as? NSNumber { return n.stringValue }
        return ""
    }

    /// Frame raw non-UTF-8 input the way the desktop expects (null + "HEX:" + hex).
    static func hexFrame(_ bytes: [UInt8]) -> String {
        "\u{0}HEX:" + bytes.map { String(format: "%02x", $0) }.joined()
    }

    /// The desktop shows `label || name`; an empty label string (common in YAML)
    /// must fall back to another key too, not just a missing one.
    static func label(_ o: [String: Any], fallback key: String) -> String {
        let lbl = (o["label"] as? String) ?? ""
        return lbl.isEmpty ? (o[key] as? String ?? "") : lbl
    }

    // MARK: Inbound

    enum Inbound {
        // `hosts` is the Mac's current candidate address list (empty from an
        // older Mac that doesn't advertise one). `platform` is what the server
        // runs on ("macos"/"linux"; nil from an older build — treat as a Mac).
        // `build` is the lpm it runs, nil from a build too old to say. `features`
        // names requests it answers that an older Mac would silently ignore.
        case paired(deviceId: String, token: String, serverId: String?, serverName: String?,
                    hosts: [String], platform: String?, build: MacBuild?, features: Set<String>)
        // Approve-on-Mac pairing: the Mac accepted the request and put up its Allow
        // dialog, showing the same match code both screens display.
        case pairPending(matchCode: String)
        // Approve-on-Mac pairing was refused: "busy" (another request in flight),
        // "declined" (user tapped Deny — or, with a `message`, a headless host
        // that can't show the dialog at all), or "timeout" (no answer).
        case pairDenied(reason: String, message: String?)
        case ready(serverId: String?, serverName: String?, hosts: [String], platform: String?,
                   build: MacBuild?, features: Set<String>, wake: [WakeTarget], launcher: Int?)
        // The Mac is about to close this connection on purpose: "sleep", "quit" or
        // "off" (remote control turned off), with when it said so (ms).
        case bye(reason: String, at: Int?)
        case error(String)
        // The projects reply also brings the Mac's work-status palette (the
        // user's own statuses and the order they put the menu in), since the
        // menu is only ever opened against a project from this same list. So
        // does the Mac's auto pull setting, which every project's choice follows,
        // how many seen agents a project lists before folding the rest, whether
        // it keeps finished agents as seen once opened, and the quality its new
        // videos start with.
        case projects([Project], workStatuses: [CustomWorkStatus], workStatusOrder: [String],
                      autoPullMode: AutoPullMode, seenAgentsShown: Int, keepFinishedAgents: Bool,
                      videoQuality: VideoQuality?)
        // `pins` is nil from a Mac without "projectPins".
        case sidebar(order: [String], groups: [ProjectFolder], pins: [String]?)
        // Server push: the Mac's folders, order or pins changed.
        case sidebarChanged
        // Local agent token-usage stats (the desktop Stats page). `stats` is nil on
        // a hard failure; the scan runs on the Mac and replies asynchronously.
        case stats(AgentStats?, error: String?)
        // Agent plan-usage meters (the desktop Usage page). `limitsChanged` is a
        // server push carrying the whole snapshot, not a hint to re-request.
        case limits(LimitsSnapshot?, error: String?)
        // The Mac's limit reminders, as a reply or after any change; `error` when
        // a change was refused.
        case limitReminders([LimitReminder], error: String?)
        // The answer to `readUsage`; the reading itself arrives as `limitsChanged`.
        case readUsage(account: String, error: String?)
        // The `lpm generate` requests waiting for a yes, as a reply or after any
        // change; and the answer to one of them.
        case generateRequests([GenerateRequest])
        case answerGenerate(id: String, error: String?)
        // The `lpm signin` requests waiting on the person, as a reply or after any
        // change; and the answer to one of them.
        case signinRequests([SignInRequest])
        case answerSignin(id: String, error: String?)
        // Stop everything done: how many Always logins went back to Ask.
        case stopSignins(changed: Int, error: String?)
        case wake(ok: Bool)
        case weeklyRecap(RecapPick, recap: WeeklyRecap?, error: String?)
        case limitsChanged(LimitsSnapshot)
        /// Synthesized speech for a read-aloud request. `audio` is base64 AAC.
        case ttsSpeak(reqId: String, audio: String?, error: String?)
        case terminals(project: String, [TerminalInfo])
        case slash(id: String, [SlashCommand])
        /// A terminal agent's recent answers, newest first; nil `answers` on failure.
        case answers(id: String, reqId: String, answers: [RecentAnswer]?, error: String?)
        case conversation(ConversationUpdate)
        case conversationPage(reqId: String, ConversationPage?, error: String?)
        case conversationDetail(reqId: String, parts: [ConversationPart]?, error: String?)
        case conversationImage(reqId: String, data: Data?, error: String?)
        /// The chat's pins once one was added or taken off.
        case conversationPins(reqId: String, [ConversationPin]?, error: String?)
        /// The chat's videos once one was asked for or taken away.
        case answerVideos(reqId: String, [AnswerVideo]?, error: String?)
        case mentions(project: String, [MentionEntry], computers: [MentionComputer])
        case history(project: String, [HistoryRow])
        case upload(id: String, reqId: String, path: String)
        case uploadStep(UploadStep)
        case dictation(DictationEvent)
        /// `scheduled` is nil from a Mac that doesn't send it here.
        case status(project: String, [StatusEntry], seen: [StatusEntry], scheduled: [String]?)
        case jobs([AutomationJob], machines: [AutomationMachine], defaultAgent: String?, missingAgents: [String], error: String?)
        case jobHistory(project: String, jobId: String, entries: [AutomationHistoryEntry], error: String?)
        case jobLiveOutput(project: String, jobId: String, live: AutomationLiveOutput?, error: String?)
        case mailPreview(project: String, jobId: String, mail: AutomationMail?, error: String?)
        case automationMutation(project: String, jobId: String, error: String?)
        case automationsPause(error: String?)
        case automationFollowup(project: String, jobId: String, error: String?)
        case automationAnswer(project: String, jobId: String, error: String?)
        case jobConfig(project: String, jobId: String, job: [String: Any]?, error: String?)
        case jobSaved(id: String, error: String?)
        case jobDeleted(id: String, error: String?)
        case jobsChanged
        // `reset` false means `data` is the slice this phone missed while it was
        // away — append it and keep the screen. `off` is the terminal's byte-stream
        // position after `data` (nil from a Mac too old to send one, which turns
        // stream tracking off). See `output`.
        case seed(id: String, cols: Int, rows: Int, data: String, owner: ControlOwner?,
                  draftText: String?, draftRev: Int, draftTodo: String?, off: Int?, reset: Bool)
        case control(id: String, owner: ControlOwner?)
        case size(id: String, cols: Int, rows: Int)
        // `off` is the byte-stream position after this chunk, so the phone can tell
        // a chunk a seed already covered from one that follows a dropped frame.
        case output(id: String, data: String, off: Int?)
        case exit(id: String, code: Int, gone: Bool)
        // A duplicate/remove reply. `error` is nil on success; `name` is the new
        // duplicate's name (duplicate only). The projects list refreshes off the
        // `projects-changed` push, so these carry only the failure to surface.
        // A per-copy progress tick while a duplicate batch runs.
        case duplicateProgress(done: Int, total: Int, name: String)
        // The final duplicate result. `error` is nil on success; `warning` is a
        // non-fatal note (e.g. copies made but the run task needs the Mac app open).
        case duplicate(DuplicateReply)
        // The desktop's persisted duplicate-modal toggle defaults.
        case duplicateDefaults(excludeUncommitted: Bool, reinstallDeps: Bool, pullLatest: Bool)
        // `warning` says what went wrong in the copy's cleanup script; it's gone all the same.
        case remove(error: String?, warning: String?)
        // A rename-project reply (label change). `error` nil on success; the list
        // itself refreshes off the projects-changed push.
        case renameProject(project: String, error: String?)
        // A setProjectAbout reply, settled like a rename.
        case setProjectAbout(project: String, error: String?)
        // A setCopyPorts reply; the list refreshes off the projects-changed push.
        case setCopyPorts(project: String, error: String?)
        // A copyScripts, setCopyScripts or allowCopyScripts reply: the scripts as they are now.
        case copyScripts(project: String, scripts: CopyScripts?, error: String?)
        // A link's site icon as a data URL, nil when the site has none.
        case linkIcon(url: String, icon: String?)
        /// A project file's text; nil when it isn't text or the Mac couldn't send it whole.
        case file(project: String, path: String, text: String?)
        // A setWorkStatus reply. `error` nil on success; the row itself refreshes
        // off the projects-changed push, over the optimistic status.
        case setWorkStatus(project: String, error: String?)
        // A setAutoPull reply, settled the same way as setWorkStatus.
        case setAutoPull(project: String, error: String?)
        // The Claude Account menu's accounts and switching state; nil on a failure.
        case claudeAccounts(ClaudeAccounts?)
        // A setClaudeAccount reply, settled the same way as setWorkStatus.
        case setClaudeAccount(project: String, error: String?)
        case codexAccounts(CodexAccounts?)
        case setCodexAccount(project: String, error: String?)
        // A sidebar folder mutation reply (create/rename/delete/move). On success it
        // carries the updated sidebar so the phone re-renders in place; `error` is
        // the failure to surface.
        case sidebarMutation(order: [String], groups: [ProjectFolder], pins: [String]?, error: String?)
        // One byte range of a previewed file (or why it couldn't be read).
        case fileChunk(FileChunk)
        // A runAction/newTerminal request the Mac couldn't execute (e.g. the
        // app isn't open there). Success acks carry nothing and stay .unknown.
        case actionFailed(project: String, error: String)
        // A Show on <computer> the Mac couldn't do; one it did carries nothing.
        case revealTerminal(error: String?)
        // A limit bar's Switch to or Continue at the Mac couldn't do.
        case limitWayFailed(error: String)
        // The Mac's Open on <phone>: open this tab here.
        case openTab(project: String, id: String)
        // The agents a new tab can start, past conversations to resume, one
        // project folder for Files, and where a path typed into Go to File leads.
        case agentOptions([AgentOption])
        case agentSessions(AgentSessionsPage)
        case chatSearch(ChatSearchPage)
        case listDir(ProjectDirContents)
        case locatePath(LocatedPath)
        case serviceOp(error: String?)
        /// The answers to `start` and `toggleService`; an older Mac names neither
        /// the project nor the service.
        case startReply(project: String?, error: String?)
        case toggleReply(project: String?, service: String?, error: String?)
        case restartReply(project: String?, service: String?, error: String?)
        case projectsChanged
        case statusChanged(project: String)
        // Git review replies. Each carries the project it belongs to; `error` is
        // nil on success. `git` returns nil snapshot only on a hard failure — a
        // non-repo is a successful snapshot with isRepo == false.
        case git(project: String, snapshot: GitSnapshot?, error: String?)
        case gitDiff(project: String, path: String, diff: String, binary: Bool, truncated: Bool, error: String?)
        case gitDiffs(project: String, entries: [GitDiffEntry], error: String?)
        case gitCommit(project: String, error: String?, hook: CommitHookFailure?)
        case gitPush(project: String, error: String?)
        case gitGenMessage(project: String, message: String?, error: String?, limit: AILimitReply?, retried: AIRetried?)
        case gitGenPr(project: String, title: String?, body: String?, error: String?, limit: AILimitReply?, retried: AIRetried?)
        case gitCreatePr(project: String, url: String?, error: String?)
        case gitPull(project: String, error: String?)
        case gitFetch(project: String, error: String?)
        case gitAutoPullUndo(project: String, error: String?)
        case gitBranches(project: String, current: String, branches: [GitBranch], error: String?)
        case gitCheckout(project: String, error: String?)
        case gitCreateBranch(project: String, error: String?)
        // `undo` names the copy the Mac kept, for gitRestoreDiscarded; older Macs
        // keep none.
        case gitDiscardAll(project: String, undo: String?, error: String?)
        case gitRestoreDiscarded(project: String, error: String?)
        case gitDiscardFiles(project: String, paths: [String], undo: String?, error: String?)
        // A merge-conflicts action's reply, whichever of them it was.
        case gitConflict(project: String, verb: String, error: String?)
        case gitMergeRun(GitMergeRun)
        case agentDialog(AgentDialogRead)
        case actionPopup(ActionPopupReply)
        // Every action waiting to run after something, and the answers to asking
        // what one can wait for, arming one and ending one.
        case runAfter([RunAfterWait])
        case runAfterOptions(project: String, action: String, options: [RunAfterOption], error: String?)
        case runAfterArm(project: String, error: String?)
        // What runs in a terminal, and what the Mac will tell this phone the end of.
        case tellWhen(TellWhenEvent)
        // The Mac's whole to-do list, as a reply to any to-do request or a push.
        case todos(rev: Int, items: [TodoItem], error: String?)
        // What the run of a to-do to review left.
        case todoResult(TodoResult)
        // Every tab's queued prompts, as a reply to any queue request or a push;
        // a prompt the Mac wouldn't queue comes back to go in its tab's input.
        case queued(rev: Int, items: [QueuedPrompt], refused: RefusedPrompt?, reqId: String?)
        case gitScanSecrets(SecretScanReply)
        case gitFileParts(FilePartsReply)
        case envSecret(EnvSecretReply)
        case gitBranchFiles(BranchFilesReply)
        case gitTurnFiles(TurnFilesReply)
        case gitTurnDiffs(TurnDiffsReply)
        case gitBranchDiffs(project: String, entries: [GitDiffEntry], error: String?)
        case gitPrDiscussion(PrDiscussionReply)
        case gitReviewThreads(ReviewThreadsReply)
        case gitReviewThread(ReviewThreadChange)
        case prReview(PrReply)
        case gitIssues(RepoIssuesReply)
        case mergedCopies([MergedCopy])
        case copyWork(CopyWorkReply)
        case gitIssue(RepoIssueReply)
        case startFromIssue(IssueStartReply)
        case talkPlan(TalkPlanReply)
        case talkRun(TalkRunReply)
        case gitCheckLog(CheckLogReply)
        case writeFile(FileWriteReply)
        // Server push: watched files changed for this project (already debounced).
        case gitChanged(project: String)
        // Commit history: a page of the branch's commits, one commit's files and
        // one file's patch in it. `error` is nil on success.
        case gitHistory(project: String, skip: Int, page: HistoryPage?, error: String?)
        case gitHistorySearch(project: String, query: String, page: HistoryPage?, error: String?)
        // The pull request made from each branch; nil when the Mac couldn't say.
        case gitBranchPulls(project: String, pulls: [GitBranchPull]?)
        // How the branch stands on CI (nil when it has none to show), and the
        // failed jobs run again. `error` is nil on success.
        case gitChecks(project: String, checks: GitChecks?, error: String?)
        // Keep fixing until green, as a reply or as any change after it.
        case ciFixLoop(project: String, loop: CiFixLoop?, error: String?)
        case gitCommitChecks(project: String, states: [String: CiCheck.State])
        case gitChecksRerun(project: String, error: String?)
        // The open pull request merged, and whether its branch went with it.
        case gitMergePr(project: String, number: Int, deletedBranch: Bool, error: String?)
        // Merge When Checks Pass armed or stopped, and how a wait stands (pushed).
        case gitMergeWhenReady(project: String, cancel: Bool, error: String?)
        case gitMergeWatch(project: String, watch: GitMergeWatch)
        case gitCommitFiles(project: String, hash: String, files: [CommitFile]?, error: String?)
        case gitCommitPatch(project: String, hash: String, path: String, result: GitDiffResult?, error: String?)
        // An Auto Commit / Auto Create PR run's whole state, pushed on every
        // change. `run` is nil when the Mac holds none for the project.
        case gitAuto(project: String, run: GitAutoRun?, error: String?)
        case gitAutoSwitchBase(project: String, base: String, error: String?, pullError: String?)
        // Ack for an apnsToken registration.
        case apnsToken(ok: Bool, count: AgentIconCount.Count?)
        // How an answer sent from a notification went; `error` is a sentence to show.
        case answerAgent(reqId: String, error: String?)
        // How a rewind to before a prompt went; `error` is a sentence to show. `undo`
        // brings back the files lpm put back, when it did.
        case rewindAgent(reqId: String, RewindReply)
        // What a start would miss, nil when there's no telling; and after a fix.
        case startCheck(project: String, profile: String, service: String, items: [StartItem]?)
        case startFix(project: String, profile: String, items: [StartItem]?, open: String?, error: String?)
        // A stop sent from a chat: whether the agent handed the prompt back.
        case stopAgent(reqId: String, back: Bool?, error: String?)
        case takeBack(reqId: String, taken: QueuedTaken?, error: String?)
        // The mode a tab's agent is in now, after a switch; `error` is a sentence to show.
        case setAgentMode(reqId: String, mode: ConversationMode?, error: String?)
        // What a tab's agent runs on, asked for or after a switch; `error` is a sentence to show.
        case chatModel(reqId: String, model: ChatModel?, error: String?)
        // Undoing an agent's turn: the turns a tab can undo, what undoing one would
        // do, the undo, and its Undo.
        case undoTurns(reqId: String, turns: [TurnCheckpoint]?, error: String?)
        case undoTurnPlan(reqId: String, plan: UndoPlan?, error: String?)
        case undoTurn(reqId: String, undo: String?, error: String?)
        case undoTurnRedo(reqId: String, error: String?)
        case mcpServersReply(McpServersReply)
        case mcpServersChanged(project: String)
        // The tabs shared on the Mac, as a reply or after any change; the answer to
        // sharing one or changing one; and a guest typing in one.
        case tabShares([TabShare])
        case shareChange(shares: [TabShare]?, error: String?)
        case shareTyped(guest: String)
        // What Claude Code's /status says, or why it couldn't be read.
        case agentStatus(reqId: String, reply: AgentStatusReply)
        case liveActivity(ok: Bool)
        // Composer parity replies.
        case composerActions([ComposerAction])
        // One transform variant settled (`text` on success, `error` on failure);
        // `reqId` matches it to the request, `idx` to the variant slot.
        case transformVariant(reqId: String, idx: Int, text: String?, error: String?)
        // The transform batch finished; `ok` is true if any variant succeeded.
        case transformDone(reqId: String, ok: Bool)
        // A composer draft mirrored from the Mac. `origin` is "mac" for a
        // desktop-typed draft or the sending phone's deviceId (so we drop our own
        // echo); `rev` is the monotonic revision for stale-frame rejection; `todo`
        // the to-do the prompt is, if it is one.
        case composerDraft(id: String, text: String, rev: Int, origin: String, todo: String?)
        case services(project: String, running: Bool, services: [ServiceInfo], error: String?)
        case serviceLogs(project: String, paneIndex: Int, text: String?, error: String?)
        // A polled background-action snapshot; `snapshot` is nil once the run has
        // been reaped on the Mac (or never existed).
        case actionBgOutput(runId: String, snapshot: ActionBgOutput?)
        // A background run the Mac refused to start (bad request).
        case actionBgStartFailed(runId: String, error: String)
        // The project's background runs, for re-attaching after a reconnect.
        case backgroundRuns(project: String, runs: [BackgroundRunSummary])
        case historyQuery(items: [HistoryItem], hasMore: Bool)
        case historySaveDraft(ok: Bool)
        case historyToggleFavorite(id: String, favorite: Bool, error: String?)
        // setFolder / deleteFolder acks don't echo an id, so the UI updates
        // optimistically and treats these as confirm-or-refresh signals.
        case historyMutated(ok: Bool, error: String?)
        // A delete's message as it was; nil when it can't be put back.
        case historyDeleted(message: [String: Any]?, error: String?)
        case historyRestored(error: String?)
        case historyFolders([HistoryFolder])
        case historyCreateFolder(folder: HistoryFolder?, error: String?)
        // Project creation / discovery + config editing replies. Reads carry their
        // decoded payload (nil on failure); writes carry only the failure to surface.
        case listDirs(listing: DirListing?, error: String?)
        case makeDir(listing: DirListing?, error: String?)
        case listSshHosts(hosts: [SshHostInfo], error: String?)
        case checkSshProject(reqId: String, answer: SshCheckAnswer)
        // The Mac's own connections, and one of them's pairing offer for this phone.
        case machines([RemoteMachine])
        case machinePair(slug: String, offer: MachinePairOffer?, error: String?)
        case createProject(name: String, error: String?)
        case createSshProject(name: String, error: String?)
        case cloneProject(name: String, error: String?)
        case readConfig(project: String, layer: String, content: String, available: Bool, shared: SharedStart?, error: String?)
        // `name` is the possibly-renamed project (project layer); echoes the input
        // otherwise.
        case saveConfig(project: String, layer: String, name: String, error: String?)
        case serviceBody(project: String, key: String, body: [String: Any]?, source: String, error: String?)
        case actionBody(project: String, key: String, body: [String: Any]?,
                        section: String, source: String, error: String?)
        case saveService(project: String, key: String, error: String?)
        case deleteService(project: String, key: String, error: String?)
        case saveProfile(project: String, name: String, error: String?)
        case deleteProfile(project: String, name: String, error: String?)
        case saveAction(project: String, key: String, error: String?)
        case deleteAction(project: String, key: String, error: String?)
        // Session memory replies. `list` is nil only on a hard failure — an empty
        // folder is a successful list with `exists` false. `memorySession` carries
        // the full document, the list only a preview.
        case memory(project: String, list: MemoryList?, error: String?)
        case memorySession(project: String, name: String, session: MemorySession?, error: String?)
        case memorySave(project: String, name: String, error: String?)
        case memoryDelete(project: String, name: String, error: String?)
        // Server push: a session-memory file changed on disk. `project` is the
        // OWNER folder name, which for a duplicate is its original's.
        case memoryChanged(project: String)
        case memorySearch(project: String, query: String, hits: [MemorySearchHit]?, error: String?)
        // Any `lpmCommand*` reply, matched to its request by reqId; and the push
        // when a command or folder changed ("" = the global list only).
        case lpmCommandReply(LpmCommandReply)
        case lpmCommandsChanged(project: String)
        // Notes replies. Each echoes the keys it was addressed by (chatId, message
        // id, hash, query, beforeId) so an out-of-order reply is matchable.
        case notesChats(project: String, chats: [NoteChat], error: String?)
        case notesCreateChat(project: String, chat: NoteChat?, error: String?)
        case notesRenameChat(project: String, chatId: String, error: String?)
        case notesPinChat(project: String, chatId: String, pinned: Bool, error: String?)
        case notesDeleteChat(project: String, chatId: String, error: String?)
        case notesMessages(project: String, chatId: String, beforeId: String,
                           messages: [NoteMessage], error: String?)
        case notesAddMessage(project: String, chatId: String, message: NoteMessage?, error: String?)
        case notesEditMessage(project: String, id: String, error: String?)
        case notesDeleteMessage(project: String, id: String, error: String?)
        case notesSearch(project: String, query: String, hits: [NoteSearchHit], error: String?)
        case notesMentions(reqId: String, notes: [MentionNote]?, error: String?)
        case notesSearchOthers(project: String, query: String, hits: [NoteSearchHit])
        // `data` is the attachment's bytes as base64 (nil on failure).
        case notesAttachment(project: String, hash: String, data: String?, error: String?)
        // Updating lpm on the Mac. `updateInstall` only answers an install that
        // stopped short; one that finished restarts lpm instead.
        case updateCheck(MacUpdateCheck)
        case updateProgress(MacUpdateStep)
        case updateInstall(cancelled: Bool, error: String?)
        case updateCancel(stopping: Bool)
        // The install waiting for work to finish: the push every phone hears
        // when it changes, and the answers to asking for one and calling it off.
        case updateScheduled(ScheduledUpdate?)
        case updateSchedule(ScheduledUpdate?, error: String?)
        case updateUnschedule(cancelled: Bool)
        // Keep awake on the Mac: its whole state, as a reply or after any change,
        // and the answer to a change asked for here (`state` rides a refusal too).
        case keepAwake(MacKeepAwake)
        case keepAwakeSet(MacKeepAwake?, error: String?)
        // Lock or sleep: what the Mac can do and whether it sleeps once its
        // agents finish, and the answer to lockScreen / sleepNow / sleepWhenIdle.
        case disk(MacDisk)
        case diskClean(MacDisk?, error: String?)
        case power(MacPower)
        case powerSet(MacPower.Action, state: MacPower?, error: String?)
        // The login helper's answer to launchLpm: nil once lpm answers, else why not.
        case launchLpm(error: String?)
        case pong
        case unknown

        static func parse(_ text: String) -> Inbound {
            guard let data = text.data(using: .utf8),
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let t = obj["t"] as? String
            else { return .unknown }

            switch t {
            case "paired":
                return .paired(deviceId: obj["deviceId"] as? String ?? "",
                               token: obj["token"] as? String ?? "",
                               serverId: obj["serverId"] as? String,
                               serverName: obj["serverName"] as? String,
                               hosts: obj["hosts"] as? [String] ?? [],
                               platform: obj["platform"] as? String,
                               build: MacBuild(obj),
                               features: Set(obj["features"] as? [String] ?? []))
            case "pairPending":
                return .pairPending(matchCode: obj["matchCode"] as? String ?? "")
            case "pairDenied":
                return .pairDenied(reason: obj["reason"] as? String ?? "declined",
                                   message: obj["message"] as? String)
            case "ready":
                return .ready(serverId: obj["serverId"] as? String,
                              serverName: obj["serverName"] as? String,
                              hosts: obj["hosts"] as? [String] ?? [],
                              platform: obj["platform"] as? String,
                              build: MacBuild(obj),
                              features: Set(obj["features"] as? [String] ?? []),
                              wake: (obj["wake"] as? [[String: Any]] ?? []).compactMap(WakeTarget.init),
                              launcher: obj["launcher"] as? Int)
            case "bye":
                return .bye(reason: obj["reason"] as? String ?? "", at: obj["at"] as? Int)
            case "error": return .error(obj["error"] as? String ?? "error")
            case "projects":
                // A Mac too old to send a palette gets the shipped one.
                return .projects(
                    (obj["projects"] as? [[String: Any]] ?? []).map(Project.init),
                    workStatuses: (obj["workStatuses"] as? [[String: Any]])
                        .map { $0.compactMap(CustomWorkStatus.init) } ?? defaultWorkStatusPalette,
                    workStatusOrder: obj["workStatusOrder"] as? [String] ?? [],
                    autoPullMode: AutoPullMode(wire: obj["autoPullMode"]),
                    seenAgentsShown: min(max(obj["seenAgentsShown"] as? Int ?? 3, 1), 10),
                    keepFinishedAgents: obj["keepFinishedAgents"] as? Bool ?? false,
                    videoQuality: VideoQuality(wire: obj["videoQuality"])
                )
            case "sidebar":
                return .sidebar(
                    order: obj["order"] as? [String] ?? [],
                    groups: (obj["groups"] as? [[String: Any]] ?? []).map(ProjectFolder.init),
                    pins: obj["pins"] as? [String]
                )
            case "sidebar-changed": return .sidebarChanged
            case "ttsSpeak":
                let ok = obj["ok"] as? Bool ?? false
                return .ttsSpeak(reqId: obj["reqId"] as? String ?? "",
                                 audio: ok ? obj["audio"] as? String : nil,
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't synthesize speech."))
            case "stats":
                let ok = obj["ok"] as? Bool ?? false
                return .stats(ok ? AgentStats(obj["stats"] as? [String: Any] ?? [:], reply: obj) : nil,
                              error: ok ? nil : (obj["error"] as? String ?? "Couldn't load stats."))
            case "weeklyRecap":
                let ok = obj["ok"] as? Bool ?? false
                let pick = RecapPick(week: RecapWeek(rawValue: obj["week"] as? String ?? "") ?? .last,
                                     period: RecapPeriod(rawValue: obj["period"] as? String ?? "") ?? .week)
                return .weeklyRecap(pick,
                                    recap: ok ? WeeklyRecap(obj["recap"] as? [String: Any] ?? [:]) : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the week."))
            case "limits":
                let ok = obj["ok"] as? Bool ?? false
                return .limits(ok ? LimitsSnapshot(obj) : nil,
                               error: ok ? nil : (obj["error"] as? String ?? usageGenericError))
            case "readUsage":
                let ok = obj["ok"] as? Bool ?? false
                return .readUsage(account: obj["account"] as? String ?? claudeMainLogin,
                                  error: ok ? nil : (obj["error"] as? String ?? "Couldn't read this account."))
            case "limitReminders":
                let refused = obj["ok"] as? Bool == false
                return .limitReminders((obj["reminders"] as? [[String: Any]] ?? []).compactMap(LimitReminder.init),
                                       error: refused ? (obj["error"] as? String ?? usageGenericError) : nil)
            case "generateRequests":
                return .generateRequests((obj["requests"] as? [[String: Any]] ?? []).compactMap(GenerateRequest.init))
            case "answerGenerate":
                let ok = obj["ok"] as? Bool ?? false
                return .answerGenerate(id: obj["id"] as? String ?? "",
                                       error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't answer it."))
            case "signinRequests":
                return .signinRequests((obj["requests"] as? [[String: Any]] ?? []).compactMap(SignInRequest.init))
            case "answerSignin":
                let ok = obj["ok"] as? Bool ?? false
                return .answerSignin(id: obj["id"] as? String ?? "",
                                     error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't answer it."))
            case "stopSignins":
                let ok = obj["ok"] as? Bool ?? false
                return .stopSignins(changed: obj["changed"] as? Int ?? 0,
                                    error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't stop them."))
            case "wake":
                return .wake(ok: obj["ok"] as? Bool ?? false)
            case "terminals":
                return .terminals(project: obj["project"] as? String ?? "",
                                  (obj["terminals"] as? [[String: Any]] ?? []).map(TerminalInfo.init))
            case "slash":
                return .slash(id: obj["id"] as? String ?? "",
                              (obj["commands"] as? [[String: Any]] ?? []).map(SlashCommand.init))
            case "answers":
                let ok = obj["ok"] as? Bool ?? false
                return .answers(id: obj["id"] as? String ?? "",
                                reqId: Wire.reqIdString(obj["reqId"]),
                                answers: ok ? (obj["answers"] as? [[String: Any]] ?? []).map(RecentAnswer.init) : nil,
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the agent's answers."))
            case "conversation":
                return .conversation(ConversationUpdate(obj))
            case "conversationPage":
                let ok = obj["ok"] as? Bool ?? false
                return .conversationPage(reqId: Wire.reqIdString(obj["reqId"]), ok ? ConversationPage(obj) : nil,
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the conversation."))
            case "conversationDetail":
                let ok = obj["ok"] as? Bool ?? false
                return .conversationDetail(reqId: Wire.reqIdString(obj["reqId"]),
                                           parts: ok ? (obj["parts"] as? [[String: Any]] ?? []).map(ConversationPart.init) : nil,
                                           error: ok ? nil : (obj["error"] as? String ?? "Couldn't read this step."))
            case "conversationImage":
                let data = obj["ok"] as? Bool == true ? (obj["data"] as? String).flatMap { Data(base64Encoded: $0) } : nil
                return .conversationImage(reqId: Wire.reqIdString(obj["reqId"]), data: data,
                                          error: data != nil ? nil : (obj["error"] as? String ?? "Couldn't load the image."))
            case "conversationPin", "conversationUnpin":
                let ok = obj["ok"] as? Bool ?? false
                return .conversationPins(reqId: Wire.reqIdString(obj["reqId"]),
                                         ok ? ConversationPin.list(obj["pins"]) ?? [] : nil,
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't change the pins."))
            case "answerVideo", "answerVideoRemake", "answerVideoRemove":
                let ok = obj["ok"] as? Bool ?? false
                return .answerVideos(reqId: Wire.reqIdString(obj["reqId"]),
                                     ok ? AnswerVideo.list(obj["videos"]) ?? [] : nil,
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't make the video."))
            case "mentions":
                return .mentions(project: obj["project"] as? String ?? "",
                                 (obj["entries"] as? [[String: Any]] ?? []).map(MentionEntry.init),
                                 computers: (obj["computers"] as? [[String: Any]] ?? []).map(MentionComputer.init))
            case "history":
                return .history(project: obj["project"] as? String ?? "",
                                (obj["rows"] as? [[String: Any]] ?? []).map(HistoryRow.init))
            case "upload":
                let ok = obj["ok"] as? Bool ?? false
                return .upload(id: obj["id"] as? String ?? "",
                               reqId: Wire.reqIdString(obj["reqId"]),
                               path: ok ? (obj["path"] as? String ?? "") : "")
            case "uploadBegin", "uploadChunk", "uploadDone":
                return .uploadStep(UploadStep(obj))
            case "dictation":
                return .dictation(DictationEvent(obj))
            case "status":
                return .status(project: obj["project"] as? String ?? "",
                               (obj["status"] as? [[String: Any]] ?? []).map(StatusEntry.init),
                               seen: (obj["seen"] as? [[String: Any]] ?? []).map(StatusEntry.init),
                               scheduled: obj["scheduledPanes"] as? [String])
            case "jobs":
                let ok = obj["ok"] as? Bool ?? false
                return .jobs(ok ? (obj["jobs"] as? [[String: Any]] ?? []).map(AutomationJob.init) : [],
                             machines: (obj["machines"] as? [[String: Any]] ?? []).map(AutomationMachine.init),
                             defaultAgent: (obj["defaultAgent"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                             missingAgents: obj["missingAgents"] as? [String] ?? [],
                             error: ok ? nil : (obj["error"] as? String ?? "Couldn't load automations."))
            case "jobHistory":
                let ok = obj["ok"] as? Bool ?? false
                return .jobHistory(project: obj["project"] as? String ?? "",
                                   jobId: obj["jobId"] as? String ?? "",
                                   entries: ok ? (obj["entries"] as? [[String: Any]] ?? []).map(AutomationHistoryEntry.init) : [],
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't load run history."))
            case "jobLiveOutput":
                let ok = obj["ok"] as? Bool ?? false
                return .jobLiveOutput(project: obj["project"] as? String ?? "",
                                      jobId: obj["jobId"] as? String ?? "",
                                      live: ok ? AutomationLiveOutput(obj["live"] as? [String: Any]) : nil,
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't load live output."))
            case "mailPreview":
                let ok = obj["ok"] as? Bool ?? false
                return .mailPreview(project: obj["project"] as? String ?? "",
                                    jobId: obj["jobId"] as? String ?? "",
                                    mail: ok ? AutomationMail(obj["mail"] as? [String: Any]) : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Gmail didn't answer."))
            case "pauseJobs", "resumeJobs":
                let ok = obj["ok"] as? Bool ?? false
                return .automationsPause(error: ok ? nil : (obj["error"] as? String ?? "Couldn't update the automations."))
            case "runJob", "stopJob", "takeOverJob", "continueJobRun", "setJobEnabled", "skipJobRun":
                let ok = obj["ok"] as? Bool ?? false
                return .automationMutation(project: obj["project"] as? String ?? "",
                                           jobId: obj["jobId"] as? String ?? "",
                                           error: ok ? nil : (obj["error"] as? String ?? "Couldn't update the automation."))
            case "sendJobFollowup":
                let ok = obj["ok"] as? Bool ?? false
                return .automationFollowup(project: obj["project"] as? String ?? "",
                                           jobId: obj["jobId"] as? String ?? "",
                                           error: ok ? nil : (obj["error"] as? String ?? "Couldn't send the message."))
            case "answerJobQuestion", "dismissJobQuestion":
                let ok = obj["ok"] as? Bool ?? false
                return .automationAnswer(project: obj["project"] as? String ?? "",
                                         jobId: obj["jobId"] as? String ?? "",
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't send the answer."))
            case "jobConfig":
                let ok = obj["ok"] as? Bool ?? false
                return .jobConfig(project: obj["project"] as? String ?? "",
                                  jobId: obj["jobId"] as? String ?? "",
                                  job: ok ? (obj["job"] as? [String: Any]) : nil,
                                  error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the automation."))
            case "saveJob":
                let ok = obj["ok"] as? Bool ?? false
                return .jobSaved(id: obj["id"] as? String ?? "",
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the automation."))
            case "deleteJob":
                let ok = obj["ok"] as? Bool ?? false
                return .jobDeleted(id: obj["id"] as? String ?? "",
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the automation."))
            case "jobs-changed": return .jobsChanged
            case "limits-changed": return .limitsChanged(LimitsSnapshot(obj))
            case "seed":
                let draft = obj["draft"] as? [String: Any]
                return .seed(id: obj["id"] as? String ?? "",
                             cols: obj["cols"] as? Int ?? 80,
                             rows: obj["rows"] as? Int ?? 24,
                             data: obj["data"] as? String ?? "",
                             owner: ControlOwner(obj["owner"]),
                             draftText: draft?["text"] as? String,
                             draftRev: draft?["rev"] as? Int ?? 0,
                             draftTodo: draft?["todo"] as? String,
                             off: obj["off"] as? Int,
                             reset: obj["reset"] as? Bool ?? true)
            case "control":
                return .control(id: obj["id"] as? String ?? "",
                                owner: ControlOwner(obj["owner"]))
            case "size":
                return .size(id: obj["id"] as? String ?? "",
                             cols: obj["cols"] as? Int ?? 0,
                             rows: obj["rows"] as? Int ?? 0)
            case "o":
                return .output(id: obj["id"] as? String ?? "",
                               data: obj["d"] as? String ?? "",
                               off: obj["off"] as? Int)
            case "exit":
                return .exit(id: obj["id"] as? String ?? "", code: obj["code"] as? Int ?? 0,
                             gone: obj["gone"] as? Bool ?? false)
            case "duplicateProgress":
                return .duplicateProgress(done: obj["done"] as? Int ?? 0,
                                          total: obj["total"] as? Int ?? 0,
                                          name: obj["name"] as? String ?? "")
            case "duplicate":
                return .duplicate(DuplicateReply(obj))
            case "duplicateDefaults":
                return .duplicateDefaults(
                    excludeUncommitted: obj["excludeUncommitted"] as? Bool ?? false,
                    reinstallDeps: obj["reinstallDeps"] as? Bool ?? false,
                    pullLatest: obj["pullLatest"] as? Bool ?? true)
            case "remove":
                let ok = obj["ok"] as? Bool ?? false
                return .remove(error: ok ? nil : (obj["error"] as? String ?? "Couldn't remove the project."),
                               warning: obj["warning"] as? String)
            case "renameProject":
                let ok = obj["ok"] as? Bool ?? false
                return .renameProject(project: obj["project"] as? String ?? "",
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't rename the project."))
            case "setProjectAbout":
                let ok = obj["ok"] as? Bool ?? false
                return .setProjectAbout(project: obj["project"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the About."))
            case "setCopyPorts":
                let ok = obj["ok"] as? Bool ?? false
                return .setCopyPorts(project: obj["project"] as? String ?? "",
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't change the copies' ports."))
            case "copyScripts", "setCopyScripts", "allowCopyScripts":
                let ok = obj["ok"] as? Bool ?? false
                return .copyScripts(project: obj["project"] as? String ?? "",
                                    scripts: ok ? CopyScripts(obj["scripts"]) : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the scripts."))
            case "linkIcon":
                return .linkIcon(url: obj["url"] as? String ?? "", icon: obj["icon"] as? String)
            case "file":
                let whole = (obj["ok"] as? Bool ?? false) && !(obj["truncated"] as? Bool ?? false)
                return .file(project: obj["project"] as? String ?? "", path: obj["path"] as? String ?? "",
                             text: whole ? obj["content"] as? String : nil)
            case "setWorkStatus":
                let ok = obj["ok"] as? Bool ?? false
                return .setWorkStatus(project: obj["project"] as? String ?? "",
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't set the status."))
            case "setAutoPull":
                let ok = obj["ok"] as? Bool ?? false
                return .setAutoPull(project: obj["project"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't change auto pull."))
            case "claudeAccounts":
                return .claudeAccounts((obj["ok"] as? Bool ?? false) ? ClaudeAccounts(obj) : nil)
            case "setClaudeAccount":
                let ok = obj["ok"] as? Bool ?? false
                return .setClaudeAccount(project: obj["project"] as? String ?? "",
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't change the Claude account."))
            case "codexAccounts":
                return .codexAccounts((obj["ok"] as? Bool ?? false) ? CodexAccounts(obj) : nil)
            case "setCodexAccount":
                let ok = obj["ok"] as? Bool ?? false
                return .setCodexAccount(project: obj["project"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't change the Codex account."))
            case "sidebarCreateFolder", "sidebarRenameFolder", "sidebarDeleteFolder", "sidebarMoveProject",
                 "sidebarPin":
                let ok = obj["ok"] as? Bool ?? false
                let failed = t == "sidebarPin" ? "Couldn't change the pin." : "Couldn't update folders."
                return .sidebarMutation(
                    order: obj["order"] as? [String] ?? [],
                    groups: (obj["groups"] as? [[String: Any]] ?? []).map(ProjectFolder.init),
                    pins: obj["pins"] as? [String],
                    error: ok ? nil : (obj["error"] as? String ?? failed))
            case "fileChunk":
                return .fileChunk(FileChunk(obj))
            case "restartService", "stopService", "stopRestarting":
                let ok = obj["ok"] as? Bool ?? false
                let failed = ok ? nil : (obj["error"] as? String ?? "Couldn't change the service.")
                return t != "restartService" ? .serviceOp(error: failed)
                    : .restartReply(project: obj["name"] as? String, service: obj["service"] as? String, error: failed)
            case "start", "toggleService":
                let refused = obj["ok"] as? Bool ?? false ? nil : (obj["error"] as? String ?? "It didn't start.")
                let project = obj["name"] as? String
                return t == "start" ? .startReply(project: project, error: refused)
                    : .toggleReply(project: project, service: obj["service"] as? String, error: refused)
            case "runAction", "newTerminal", "resumeSession":
                if obj["ok"] as? Bool ?? true { return .unknown }
                return .actionFailed(project: obj["project"] as? String ?? "",
                                     error: obj["error"] as? String ?? "Couldn't reach the lpm app on your Mac.")
            case "revealTerminal":
                if obj["ok"] as? Bool ?? true { return .unknown }
                return .revealTerminal(error: obj["error"] as? String ?? "Couldn't reach the lpm app on your Mac.")
            case "continueWithModel", "continueAtReset":
                if obj["ok"] as? Bool ?? true { return .unknown }
                return .limitWayFailed(error: obj["error"] as? String ?? "Couldn't reach the lpm app on your Mac.")
            case "openTab":
                guard let project = obj["project"] as? String, !project.isEmpty,
                      let id = obj["id"] as? String, !id.isEmpty else { return .unknown }
                return .openTab(project: project, id: id)
            case "agentOptions":
                return .agentOptions((obj["agents"] as? [[String: Any]] ?? []).map(AgentOption.init))
            case "agentSessions": return .agentSessions(AgentSessionsPage(obj))
            case "chatSearch": return .chatSearch(ChatSearchPage(obj))
            case "listDir": return .listDir(ProjectDirContents(obj))
            case "locatePath": return .locatePath(LocatedPath(obj))
            case "projects-changed": return .projectsChanged
            case "status-changed": return .statusChanged(project: obj["project"] as? String ?? "")
            case "git":
                let ok = obj["ok"] as? Bool ?? false
                return .git(project: obj["project"] as? String ?? "",
                            snapshot: ok ? GitSnapshot(obj) : nil,
                            error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the repository."))
            case "gitDiff":
                let ok = obj["ok"] as? Bool ?? false
                return .gitDiff(project: obj["project"] as? String ?? "",
                                path: obj["path"] as? String ?? "",
                                diff: obj["diff"] as? String ?? "",
                                binary: obj["binary"] as? Bool ?? false,
                                truncated: obj["truncated"] as? Bool ?? false,
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the diff."))
            case "gitDiffs":
                let ok = obj["ok"] as? Bool ?? false
                let entries = ok ? (obj["files"] as? [[String: Any]] ?? []).map(GitDiffEntry.init) : []
                return .gitDiffs(project: obj["project"] as? String ?? "",
                                 entries: entries,
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the diffs."))
            case "gitCommit":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCommit(project: obj["project"] as? String ?? "",
                                  error: ok ? nil : (obj["error"] as? String ?? "Couldn't commit."),
                                  hook: ok ? nil : CommitHookFailure(obj["hookFailure"] as? [String: Any]))
            case "gitPush":
                let ok = obj["ok"] as? Bool ?? false
                return .gitPush(project: obj["project"] as? String ?? "",
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't push."))
            case "gitGenMessage":
                let ok = obj["ok"] as? Bool ?? false
                return .gitGenMessage(project: obj["project"] as? String ?? "",
                                      message: ok ? (obj["message"] as? String ?? "") : nil,
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't generate a message."),
                                      limit: ok ? nil : AILimitReply(obj),
                                      retried: AIRetried(obj["retried"] as? [String: Any]))
            case "gitGenPr":
                let ok = obj["ok"] as? Bool ?? false
                return .gitGenPr(project: obj["project"] as? String ?? "",
                                 title: ok ? (obj["title"] as? String ?? "") : nil,
                                 body: ok ? (obj["body"] as? String ?? "") : nil,
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't draft the pull request."),
                                 limit: ok ? nil : AILimitReply(obj),
                                 retried: AIRetried(obj["retried"] as? [String: Any]))
            case "gitCreatePr":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCreatePr(project: obj["project"] as? String ?? "",
                                    url: ok ? (obj["url"] as? String ?? "") : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the pull request."))
            case "gitPull":
                let ok = obj["ok"] as? Bool ?? false
                return .gitPull(project: obj["project"] as? String ?? "",
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't pull."))
            case "gitFetch":
                let ok = obj["ok"] as? Bool ?? false
                return .gitFetch(project: obj["project"] as? String ?? "",
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't fetch."))
            case "gitAutoPullUndo":
                let ok = obj["ok"] as? Bool ?? false
                return .gitAutoPullUndo(project: obj["project"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't undo the auto pull."))
            case "gitBranches":
                let ok = obj["ok"] as? Bool ?? false
                return .gitBranches(project: obj["project"] as? String ?? "",
                                    current: obj["current"] as? String ?? "",
                                    branches: ok ? (obj["branches"] as? [[String: Any]] ?? []).map(GitBranch.init) : [],
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't list branches."))
            case "gitCheckout":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCheckout(project: obj["project"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't switch branch."))
            case "gitCreateBranch":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCreateBranch(project: obj["project"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the branch."))
            case "gitDiscardAll":
                let ok = obj["ok"] as? Bool ?? false
                return .gitDiscardAll(project: obj["project"] as? String ?? "",
                                      undo: (obj["undo"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't discard changes."))
            case "gitDiscardFiles":
                let ok = obj["ok"] as? Bool ?? false
                return .gitDiscardFiles(project: obj["project"] as? String ?? "",
                                        paths: obj["paths"] as? [String] ?? [],
                                        undo: (obj["undo"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't discard the changes."))
            case "gitMergeResolve", "gitMergeStop", "gitMergeAbort", "gitMergeContinue", "gitConflictTake",
                 "gitConflictResolved":
                let ok = obj["ok"] as? Bool ?? false
                return .gitConflict(project: obj["project"] as? String ?? "",
                                    verb: obj["t"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't do it."))
            case "gitMergeRun": return .gitMergeRun(GitMergeRun(obj))
            case "agentDialog": return .agentDialog(AgentDialogRead(obj))
            case "actionPopup", "actionApp": return .actionPopup(ActionPopupReply(obj))
            case "todos":
                let failed = obj["ok"] as? Bool == false
                return .todos(rev: (obj["rev"] as? NSNumber)?.intValue ?? 0,
                              items: (obj["items"] as? [[String: Any]] ?? []).compactMap(TodoItem.init),
                              error: failed ? (obj["error"] as? String ?? "The Mac couldn't change the to-do.") : nil)
            case "todoResult": return .todoResult(TodoResult(obj))
            case "queued":
                let failed = obj["ok"] as? Bool == false
                let refused = failed ? RefusedPrompt(terminal: obj["terminalId"] as? String ?? "",
                                                     text: obj["text"] as? String ?? "",
                                                     error: obj["error"] as? String ?? "The Mac couldn't queue it.") : nil
                return .queued(rev: (obj["rev"] as? NSNumber)?.intValue ?? 0,
                               items: (obj["items"] as? [[String: Any]] ?? []).compactMap(QueuedPrompt.init),
                               refused: refused, reqId: obj["reqId"] as? String)
            case "runAfter":
                return .runAfter((obj["waits"] as? [[String: Any]] ?? []).compactMap(RunAfterWait.init))
            case "runAfterOptions":
                let ok = obj["ok"] as? Bool ?? false
                return .runAfterOptions(project: obj["project"] as? String ?? "", action: obj["action"] as? String ?? "",
                                        options: (obj["options"] as? [[String: Any]] ?? []).compactMap(RunAfterOption.init),
                                        error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't say what it can wait for."))
            case "runAfterArm":
                let ok = obj["ok"] as? Bool ?? false
                return .runAfterArm(project: obj["project"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "That change didn't go through."))
            case "terminalRun", "tellWhens", "tellWhen", "tellWhenDone":
                return TellWhenEvent(obj).map(Inbound.tellWhen) ?? .unknown
            case "gitScanSecrets": return .gitScanSecrets(SecretScanReply(obj))
            case "gitFileParts": return .gitFileParts(FilePartsReply(obj))
            case "envSecrets", "envSecretSave", "onePasswordItems", "onePasswordFields":
                return .envSecret(EnvSecretReply(obj))
            case "gitBranchFiles": return .gitBranchFiles(BranchFilesReply(obj))
            case "gitTurnFiles": return .gitTurnFiles(TurnFilesReply(obj))
            case "gitTurnDiffs": return .gitTurnDiffs(TurnDiffsReply(obj))
            case "gitBranchDiffs":
                let ok = obj["ok"] as? Bool ?? false
                return .gitBranchDiffs(project: obj["project"] as? String ?? "",
                                       entries: (obj["files"] as? [[String: Any]] ?? []).map(GitDiffEntry.init),
                                       error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the diffs."))
            case "gitPrDiscussion": return .gitPrDiscussion(PrDiscussionReply(obj))
            case "gitReviewThreads": return .gitReviewThreads(ReviewThreadsReply(obj))
            case "gitReviewReply": return .gitReviewThread(ReviewThreadChange(obj, resolved: false))
            case "gitReviewResolve": return .gitReviewThread(ReviewThreadChange(obj, resolved: true))
            case "prReviewRequests", "prReview", "prFiles", "prSubmitReview", "prReviewers", "prSetReviewers",
                 "prUpdateBranch":
                return .prReview(PrReply(obj))
            case "copySetupOutput":
                return .copyWork(.output(project: obj["project"] as? String ?? "", text: obj["output"] as? String))
            case "copySetupMore":
                return .copyWork(.more(project: obj["project"] as? String ?? ""))
            case "stopCopySetup":
                let ok = obj["ok"] as? Bool ?? false
                return .copyWork(.stopped(project: obj["project"] as? String ?? "",
                                          error: ok ? nil : (obj["error"] as? String ?? "Couldn't stop the setup.")))
            case "copyMerge":
                return .copyWork(.merge(project: obj["project"] as? String ?? "", CopyMerge(obj["merge"])))
            case "copyMergeInto":
                let ok = obj["ok"] as? Bool ?? false
                return .copyWork(.merged(project: obj["project"] as? String ?? "",
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't merge it."),
                                         conflicts: obj["conflicts"] as? Bool ?? false))
            case "mergedCopies":
                return .mergedCopies((obj["copies"] as? [[String: Any]] ?? []).compactMap(MergedCopy.init))
            case "gitIssues": return .gitIssues(RepoIssuesReply(obj))
            case "gitIssue": return .gitIssue(RepoIssueReply(obj))
            case "startFromIssue": return .startFromIssue(IssueStartReply(obj))
            case "talkPlan": return .talkPlan(TalkPlanReply(obj))
            case "talkRun": return .talkRun(TalkRunReply(obj))
            case "gitCheckLog": return .gitCheckLog(CheckLogReply(obj))
            case "writeFile": return .writeFile(FileWriteReply(obj))
            case "gitRestoreDiscarded":
                let ok = obj["ok"] as? Bool ?? false
                return .gitRestoreDiscarded(project: obj["project"] as? String ?? "",
                                            error: ok ? nil : (obj["error"] as? String ?? "Couldn't restore the changes."))
            case "git-changed": return .gitChanged(project: obj["project"] as? String ?? "")
            case "ciFixLoop":
                let ok = obj["ok"] as? Bool ?? false
                return .ciFixLoop(project: obj["project"] as? String ?? "",
                                  loop: (obj["loop"] as? [String: Any]).flatMap(CiFixLoop.init),
                                  error: ok ? nil : (obj["error"] as? String ?? "Couldn't keep fixing until green."))
            case "gitChecks":
                let ok = obj["ok"] as? Bool ?? false
                return .gitChecks(project: obj["project"] as? String ?? "",
                                  checks: ok ? GitChecks(obj) : nil,
                                  error: ok ? nil : (obj["error"] as? String ?? "Couldn't read CI."))
            case "gitCommitChecks":
                return .gitCommitChecks(project: obj["project"] as? String ?? "",
                                        states: CiCheck.commitStates(obj["commits"] as? [[String: Any]] ?? []))
            case "gitChecksRerun":
                let ok = obj["ok"] as? Bool ?? false
                return .gitChecksRerun(project: obj["project"] as? String ?? "",
                                       error: ok ? nil : (obj["error"] as? String ?? "Couldn't run the failed jobs again."))
            case "gitMergePrWhenReady", "gitMergePrCancel":
                let ok = obj["ok"] as? Bool ?? false
                let cancel = t == "gitMergePrCancel"
                return .gitMergeWhenReady(project: obj["project"] as? String ?? "", cancel: cancel,
                                          error: ok ? nil : (obj["error"] as? String
                                              ?? (cancel ? "Couldn't stop the merge." : "Couldn't set up the merge.")))
            case "gitMergeWatch":
                guard let watch = GitMergeWatch(obj["watch"] as? [String: Any]) else { return .unknown }
                return .gitMergeWatch(project: obj["project"] as? String ?? "", watch: watch)
            case "gitMergePr":
                let ok = obj["ok"] as? Bool ?? false
                return .gitMergePr(project: obj["project"] as? String ?? "",
                                   number: obj["number"] as? Int ?? 0,
                                   deletedBranch: obj["deletedBranch"] as? Bool ?? false,
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't merge the pull request."))
            case "gitHistory":
                let ok = obj["ok"] as? Bool ?? false
                return .gitHistory(project: obj["project"] as? String ?? "",
                                   skip: obj["skip"] as? Int ?? 0,
                                   page: ok ? HistoryPage(obj) : nil,
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the history."))
            case "gitHistorySearch":
                let ok = obj["ok"] as? Bool ?? false
                return .gitHistorySearch(project: obj["project"] as? String ?? "",
                                         query: obj["query"] as? String ?? "",
                                         page: ok ? HistoryPage(obj) : nil,
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't search the history."))
            case "gitBranchPulls":
                let pulls = (obj["pulls"] as? [[String: Any]])?.compactMap(GitBranchPull.init)
                return .gitBranchPulls(project: obj["project"] as? String ?? "",
                                       pulls: obj["ok"] as? Bool == true ? pulls : nil)
            case "gitCommitFiles":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCommitFiles(project: obj["project"] as? String ?? "",
                                       hash: obj["hash"] as? String ?? "",
                                       files: ok ? (obj["files"] as? [[String: Any]] ?? []).map(CommitFile.init) : nil,
                                       error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the commit."))
            case "gitCommitPatch":
                let ok = obj["ok"] as? Bool ?? false
                return .gitCommitPatch(project: obj["project"] as? String ?? "",
                                       hash: obj["hash"] as? String ?? "",
                                       path: obj["path"] as? String ?? "",
                                       result: ok ? GitDiffResult(diff: obj["diff"] as? String ?? "", binary: false,
                                                                  truncated: obj["truncated"] as? Bool ?? false) : nil,
                                       error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the diff."))
            case "gitAuto":
                let ok = obj["ok"] as? Bool ?? false
                return .gitAuto(project: obj["project"] as? String ?? "",
                                run: ok ? (obj["run"] as? [String: Any]).flatMap(GitAutoRun.init) : nil,
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't start."))
            case "gitAutoSwitchBase":
                let ok = obj["ok"] as? Bool ?? false
                return .gitAutoSwitchBase(project: obj["project"] as? String ?? "",
                                          base: obj["base"] as? String ?? "",
                                          error: ok ? nil : (obj["error"] as? String ?? "Couldn't switch branch."),
                                          pullError: obj["pullError"] as? String)
            case "apnsToken": return .apnsToken(ok: obj["ok"] as? Bool ?? false, count: AgentIconCount.Count(obj))
            case "answerAgent":
                let ok = obj["ok"] as? Bool ?? false
                return .answerAgent(reqId: Wire.reqIdString(obj["reqId"]),
                                    error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't send it."))
            case "rewindAgent":
                let ok = obj["ok"] as? Bool ?? false
                return .rewindAgent(reqId: Wire.reqIdString(obj["reqId"]),
                                    RewindReply(error: ok ? nil : (obj["error"] as? String ?? "Claude couldn't rewind."),
                                                undo: ok ? obj["undo"] as? String : nil,
                                                filesError: ok ? obj["filesError"] as? String : nil))
            case "startCheck":
                return .startCheck(project: obj["project"] as? String ?? "", profile: obj["profile"] as? String ?? "",
                                   service: obj["service"] as? String ?? "",
                                   items: StartItem.list(obj["items"]))
            case "startFix":
                let ok = obj["ok"] as? Bool ?? false
                return .startFix(project: obj["project"] as? String ?? "", profile: obj["profile"] as? String ?? "",
                                 items: StartItem.list(obj["items"]), open: obj["open"] as? String,
                                 error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't do that."))
            case "stopAgent":
                let ok = obj["ok"] as? Bool ?? false
                return .stopAgent(reqId: Wire.reqIdString(obj["reqId"]),
                                  back: ok ? obj["back"] as? Bool ?? false : nil,
                                  error: ok ? nil : (obj["error"] as? String ?? "The agent couldn't be stopped."))
            case "takeBack":
                let taken = obj["ok"] as? Bool == true ? (obj["taken"] as? String).flatMap(QueuedTaken.init) : nil
                return .takeBack(reqId: Wire.reqIdString(obj["reqId"]), taken: taken,
                                 error: taken == nil ? (obj["error"] as? String ?? "Try again in a moment.") : nil)
            case "setAgentMode":
                let ok = obj["ok"] as? Bool ?? false
                return .setAgentMode(reqId: Wire.reqIdString(obj["reqId"]),
                                     mode: ok ? ConversationMode(obj["mode"] as? [String: Any]) : nil,
                                     error: ok ? nil : (obj["error"] as? String ?? "The mode couldn't be switched."))
            case "chatModel", "setChatModel":
                let ok = obj["ok"] as? Bool ?? false
                return .chatModel(reqId: Wire.reqIdString(obj["reqId"]),
                                  model: ok ? ChatModel(obj["model"] as? [String: Any]) : nil,
                                  error: ok ? nil : (obj["error"] as? String ?? "The model couldn't be switched."))
            case "undoTurns":
                let ok = obj["ok"] as? Bool ?? false
                return .undoTurns(reqId: Wire.reqIdString(obj["reqId"]),
                                  turns: ok ? (obj["turns"] as? [[String: Any]] ?? []).compactMap(TurnCheckpoint.init) : nil,
                                  error: ok ? nil : (obj["error"] as? String ?? "The turns couldn't be read."))
            case "undoTurnPlan", "undoFilePlan":
                let plan = (obj["ok"] as? Bool ?? false) ? (obj["plan"] as? [String: Any]).map(UndoPlan.init) : nil
                return .undoTurnPlan(reqId: Wire.reqIdString(obj["reqId"]), plan: plan,
                                     error: plan == nil ? (obj["error"] as? String ?? "Couldn't tell what undoing would do.") : nil)
            case "undoTurn", "undoFile":
                let ok = obj["ok"] as? Bool ?? false
                return .undoTurn(reqId: Wire.reqIdString(obj["reqId"]), undo: ok ? obj["undo"] as? String : nil,
                                 error: ok ? nil : (obj["error"] as? String ?? "The turn couldn't be undone."))
            case "mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled":
                return .mcpServersReply(McpServersReply(obj))
            case "mcpServersChanged": return .mcpServersChanged(project: obj["project"] as? String ?? "")
            case "tabShares": return .tabShares(TabShare.list(obj["shares"]))
            case "shareTab", "shareEdit":
                let ok = obj["ok"] as? Bool ?? false
                return .shareChange(shares: ok ? TabShare.list(obj["shares"]) : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "The Mac couldn't change the share."))
            case "shareTyped":
                return .shareTyped(guest: obj["guest"] as? String ?? "")
            case "undoTurnRedo":
                let ok = obj["ok"] as? Bool ?? false
                return .undoTurnRedo(reqId: Wire.reqIdString(obj["reqId"]),
                                     error: ok ? nil : (obj["error"] as? String ?? "The files couldn't be brought back."))
            case "agentStatus":
                let groups = (obj["groups"] as? [[String: Any]] ?? []).compactMap(AgentStatusGroup.init)
                let error = obj["error"] as? String ?? "Claude's status couldn't be read."
                return .agentStatus(reqId: Wire.reqIdString(obj["reqId"]),
                                    reply: obj["ok"] as? Bool == true ? .read(groups) : .failed(error))
            case "liveActivity": return .liveActivity(ok: obj["ok"] as? Bool ?? false)
            case "composerActions":
                return .composerActions((obj["actions"] as? [[String: Any]] ?? []).map(ComposerAction.init))
            case "transform":
                let ok = obj["ok"] as? Bool ?? false
                return .transformVariant(reqId: Wire.reqIdString(obj["reqId"]),
                                         idx: obj["idx"] as? Int ?? 0,
                                         text: ok ? (obj["text"] as? String ?? "") : nil,
                                         error: ok ? nil : (obj["error"] as? String ?? "The rewrite failed."))
            case "transformDone":
                return .transformDone(reqId: Wire.reqIdString(obj["reqId"]), ok: obj["ok"] as? Bool ?? false)
            case "composerDraft":
                return .composerDraft(id: obj["id"] as? String ?? "",
                                      text: obj["text"] as? String ?? "",
                                      rev: obj["rev"] as? Int ?? 0,
                                      origin: obj["origin"] as? String ?? "",
                                      todo: obj["todo"] as? String)
            case "services":
                let ok = obj["ok"] as? Bool ?? false
                return .services(project: obj["project"] as? String ?? "",
                                 running: obj["running"] as? Bool ?? false,
                                 services: ok ? (obj["services"] as? [[String: Any]] ?? []).map(ServiceInfo.init) : [],
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't read services."))
            case "serviceLogs":
                let ok = obj["ok"] as? Bool ?? false
                return .serviceLogs(project: obj["project"] as? String ?? "",
                                    paneIndex: obj["paneIndex"] as? Int ?? 0,
                                    text: ok ? (obj["text"] as? String ?? "") : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the logs."))
            case "actionBgOutput":
                let found = obj["found"] as? Bool ?? false
                return .actionBgOutput(runId: obj["runId"] as? String ?? "",
                                       snapshot: found ? ActionBgOutput(obj) : nil)
            case "runActionBackground":
                if obj["ok"] as? Bool ?? true { return .unknown }
                return .actionBgStartFailed(runId: obj["runId"] as? String ?? "",
                                            error: obj["error"] as? String ?? "Couldn't start the action.")
            case "backgroundRuns":
                return .backgroundRuns(project: obj["project"] as? String ?? "",
                                       runs: (obj["runs"] as? [[String: Any]] ?? []).map(BackgroundRunSummary.init))
            case "historyQuery":
                return .historyQuery(items: (obj["items"] as? [[String: Any]] ?? []).map(HistoryItem.init),
                                     hasMore: obj["hasMore"] as? Bool ?? false)
            case "historySaveDraft":
                return .historySaveDraft(ok: obj["ok"] as? Bool ?? false)
            case "historyToggleFavorite":
                let ok = obj["ok"] as? Bool ?? false
                return .historyToggleFavorite(id: obj["id"] as? String ?? "",
                                              favorite: obj["favorite"] as? Bool ?? false,
                                              error: ok ? nil : (obj["error"] as? String ?? "Couldn't update favorite."))
            case "historyDelete":
                let ok = obj["ok"] as? Bool ?? false
                return .historyDeleted(message: ok ? obj["deleted"] as? [String: Any] : nil,
                                       error: ok ? nil : (obj["error"] as? String ?? "The history couldn't be read."))
            case "historyRestore":
                let ok = obj["ok"] as? Bool ?? false
                return .historyRestored(error: ok ? nil : (obj["error"] as? String ?? "The history couldn't be read."))
            case "historySetFolder", "historyRenameFolder", "historyDeleteFolder":
                let ok = obj["ok"] as? Bool ?? false
                return .historyMutated(ok: ok, error: ok ? nil : (obj["error"] as? String ?? "Couldn't update history."))
            case "historyFolders":
                return .historyFolders((obj["folders"] as? [[String: Any]] ?? []).map(HistoryFolder.init))
            case "historyCreateFolder":
                let ok = obj["ok"] as? Bool ?? false
                return .historyCreateFolder(
                    folder: ok ? HistoryFolder(obj["folder"] as? [String: Any] ?? [:]) : nil,
                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the folder."))
            case "listDirs":
                let ok = obj["ok"] as? Bool ?? false
                return .listDirs(listing: ok ? DirListing(obj) : nil,
                                 error: ok ? nil : (obj["error"] as? String ?? "Couldn't list folders."))
            case "makeDir":
                let ok = obj["ok"] as? Bool ?? false
                return .makeDir(listing: ok ? DirListing(obj) : nil,
                                error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the folder."))
            case "listSshHosts":
                let ok = obj["ok"] as? Bool ?? false
                return .listSshHosts(hosts: ok ? (obj["hosts"] as? [[String: Any]] ?? []).map(SshHostInfo.init) : [],
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't list SSH hosts."))
            case "checkSshProject":
                return .checkSshProject(reqId: obj["reqId"] as? String ?? "", answer: SshCheckAnswer(obj))
            case "machines":
                return .machines((obj["machines"] as? [[String: Any]] ?? []).map(RemoteMachine.init))
            case "machinePair":
                let ok = obj["ok"] as? Bool ?? false
                return .machinePair(slug: obj["slug"] as? String ?? "",
                                    offer: ok ? MachinePairOffer(obj) : nil,
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't get a pairing code."))
            case "createProject":
                let ok = obj["ok"] as? Bool ?? false
                return .createProject(name: obj["name"] as? String ?? "",
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the project."))
            case "createSshProject":
                let ok = obj["ok"] as? Bool ?? false
                return .createSshProject(name: obj["name"] as? String ?? "",
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the project."))
            case "cloneProject":
                let ok = obj["ok"] as? Bool ?? false
                return .cloneProject(name: obj["name"] as? String ?? "",
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't clone the repository."))
            case "readConfig":
                let ok = obj["ok"] as? Bool ?? false
                return .readConfig(project: obj["project"] as? String ?? "",
                                   layer: obj["layer"] as? String ?? "",
                                   content: ok ? (obj["content"] as? String ?? "") : "",
                                   available: ok ? (obj["available"] as? Bool ?? true) : false,
                                   shared: ok ? SharedStart(obj) : nil,
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the config."))
            case "saveConfig":
                let ok = obj["ok"] as? Bool ?? false
                let project = obj["project"] as? String ?? ""
                return .saveConfig(project: project,
                                   layer: obj["layer"] as? String ?? "",
                                   name: obj["name"] as? String ?? project,
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the config."))
            case "serviceBody":
                let ok = obj["ok"] as? Bool ?? false
                return .serviceBody(project: obj["project"] as? String ?? "",
                                    key: obj["key"] as? String ?? "",
                                    body: ok ? (obj["body"] as? [String: Any]) : nil,
                                    source: obj["source"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the service."))
            case "actionBody":
                let ok = obj["ok"] as? Bool ?? false
                return .actionBody(project: obj["project"] as? String ?? "",
                                   key: obj["key"] as? String ?? "",
                                   body: ok ? (obj["body"] as? [String: Any]) : nil,
                                   section: obj["section"] as? String ?? "actions",
                                   source: obj["source"] as? String ?? "",
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't read the action."))
            case "saveService":
                let ok = obj["ok"] as? Bool ?? false
                return .saveService(project: obj["project"] as? String ?? "",
                                    key: obj["key"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the service."))
            case "deleteService":
                let ok = obj["ok"] as? Bool ?? false
                return .deleteService(project: obj["project"] as? String ?? "",
                                      key: obj["key"] as? String ?? "",
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the service."))
            case "saveProfile":
                let ok = obj["ok"] as? Bool ?? false
                return .saveProfile(project: obj["project"] as? String ?? "",
                                    name: obj["name"] as? String ?? "",
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the profile."))
            case "deleteProfile":
                let ok = obj["ok"] as? Bool ?? false
                return .deleteProfile(project: obj["project"] as? String ?? "",
                                      name: obj["name"] as? String ?? "",
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the profile."))
            case "saveAction":
                let ok = obj["ok"] as? Bool ?? false
                return .saveAction(project: obj["project"] as? String ?? "",
                                   key: obj["key"] as? String ?? "",
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the action."))
            case "deleteAction":
                let ok = obj["ok"] as? Bool ?? false
                return .deleteAction(project: obj["project"] as? String ?? "",
                                     key: obj["key"] as? String ?? "",
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the action."))
            case "memory":
                let ok = obj["ok"] as? Bool ?? false
                return .memory(project: obj["project"] as? String ?? "",
                               list: ok ? MemoryList(obj) : nil,
                               error: ok ? nil : (obj["error"] as? String ?? "Couldn't load session memory."))
            case "memorySession":
                let ok = obj["ok"] as? Bool ?? false
                return .memorySession(project: obj["project"] as? String ?? "",
                                      name: obj["name"] as? String ?? "",
                                      session: ok ? MemorySession(obj) : nil,
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't load the session."))
            case "memorySave":
                // A lost compare-and-swap comes back as the bare literal
                // "modified"; the screen turns that into its own copy.
                let ok = obj["ok"] as? Bool ?? false
                return .memorySave(project: obj["project"] as? String ?? "",
                                   name: obj["name"] as? String ?? "",
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't save the session."))
            case "memoryDelete":
                let ok = obj["ok"] as? Bool ?? false
                return .memoryDelete(project: obj["project"] as? String ?? "",
                                     name: obj["name"] as? String ?? "",
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the session."))
            case "memorySearch":
                let ok = obj["ok"] as? Bool ?? false
                return .memorySearch(project: obj["project"] as? String ?? "",
                                     query: obj["query"] as? String ?? "",
                                     hits: ok ? (obj["hits"] as? [[String: Any]] ?? []).map(MemorySearchHit.init) : nil,
                                     error: ok ? nil : (obj["error"] as? String ?? "Search failed."))
            case "memory-changed": return .memoryChanged(project: obj["project"] as? String ?? "")
            case "lpmCommands", "lpmCommandSave", "lpmCommandDelete", "lpmCommandFolder",
                 "lpmCommandOtherFolder", "lpmCommandConvert", "lpmCommandExpand",
                 "lpmSkillShare", "lpmSkillUpdates", "lpmSkillUpdate", "lpmSkillChanges":
                return .lpmCommandReply(LpmCommandReply(obj))
            case "lpmCommandsChanged": return .lpmCommandsChanged(project: obj["project"] as? String ?? "")
            case "notesChats":
                let ok = obj["ok"] as? Bool ?? false
                return .notesChats(project: obj["project"] as? String ?? "",
                                   chats: ok ? (obj["chats"] as? [[String: Any]] ?? []).map(NoteChat.init) : [],
                                   error: ok ? nil : (obj["error"] as? String ?? "Couldn't load notes."))
            case "notesCreateChat":
                let ok = obj["ok"] as? Bool ?? false
                return .notesCreateChat(project: obj["project"] as? String ?? "",
                                        chat: ok ? NoteChat(obj["chat"] as? [String: Any] ?? [:]) : nil,
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't create the chat."))
            case "notesRenameChat":
                let ok = obj["ok"] as? Bool ?? false
                return .notesRenameChat(project: obj["project"] as? String ?? "",
                                        chatId: obj["chatId"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't rename the chat."))
            case "notesPinChat":
                let ok = obj["ok"] as? Bool ?? false
                return .notesPinChat(project: obj["project"] as? String ?? "",
                                     chatId: obj["chatId"] as? String ?? "",
                                     pinned: obj["pinned"] as? Bool ?? false,
                                     error: ok ? nil : (obj["error"] as? String ?? "Couldn't pin the chat."))
            case "notesDeleteChat":
                let ok = obj["ok"] as? Bool ?? false
                return .notesDeleteChat(project: obj["project"] as? String ?? "",
                                        chatId: obj["chatId"] as? String ?? "",
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the chat."))
            case "notesMessages":
                let ok = obj["ok"] as? Bool ?? false
                return .notesMessages(project: obj["project"] as? String ?? "",
                                      chatId: obj["chatId"] as? String ?? "",
                                      beforeId: obj["beforeId"] as? String ?? "",
                                      messages: ok ? (obj["messages"] as? [[String: Any]] ?? []).map(NoteMessage.init) : [],
                                      error: ok ? nil : (obj["error"] as? String ?? "Couldn't load notes."))
            case "notesAddMessage":
                let ok = obj["ok"] as? Bool ?? false
                return .notesAddMessage(project: obj["project"] as? String ?? "",
                                        chatId: obj["chatId"] as? String ?? "",
                                        message: ok ? NoteMessage(obj["message"] as? [String: Any] ?? [:]) : nil,
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't add the note."))
            case "notesEditMessage":
                let ok = obj["ok"] as? Bool ?? false
                return .notesEditMessage(project: obj["project"] as? String ?? "",
                                         id: obj["id"] as? String ?? "",
                                         error: ok ? nil : (obj["error"] as? String ?? "Couldn't edit the note."))
            case "notesDeleteMessage":
                let ok = obj["ok"] as? Bool ?? false
                return .notesDeleteMessage(project: obj["project"] as? String ?? "",
                                           id: obj["id"] as? String ?? "",
                                           error: ok ? nil : (obj["error"] as? String ?? "Couldn't delete the note."))
            case "notesSearch":
                let ok = obj["ok"] as? Bool ?? false
                return .notesSearch(project: obj["project"] as? String ?? "",
                                    query: obj["query"] as? String ?? "",
                                    hits: ok ? (obj["hits"] as? [[String: Any]] ?? []).map(NoteSearchHit.init) : [],
                                    error: ok ? nil : (obj["error"] as? String ?? "Couldn't search notes."))
            case "notesMentions":
                let ok = obj["ok"] as? Bool ?? false
                return .notesMentions(reqId: obj["reqId"] as? String ?? "",
                                      notes: ok ? (obj["notes"] as? [[String: Any]] ?? []).map(MentionNote.init) : nil,
                                      error: obj["error"] as? String)
            case "notesSearchOthers":
                return .notesSearchOthers(project: obj["project"] as? String ?? "",
                                          query: obj["query"] as? String ?? "",
                                          hits: (obj["hits"] as? [[String: Any]] ?? []).map(NoteSearchHit.init))
            case "notesAttachment":
                let ok = obj["ok"] as? Bool ?? false
                return .notesAttachment(project: obj["project"] as? String ?? "",
                                        hash: obj["hash"] as? String ?? "",
                                        data: ok ? (obj["data"] as? String ?? "") : nil,
                                        error: ok ? nil : (obj["error"] as? String ?? "Couldn't open the attachment."))
            case "updateCheck": return .updateCheck(MacUpdateCheck(obj))
            case "updateProgress": return .updateProgress(MacUpdateStep(obj))
            case "updateInstall":
                let ok = obj["ok"] as? Bool ?? false
                return .updateInstall(cancelled: obj["cancelled"] as? Bool ?? false,
                                      error: ok ? nil : (obj["error"] as? String ?? "The update didn't start."))
            case "updateCancel": return .updateCancel(stopping: obj["stopping"] as? Bool ?? false)
            case "updateScheduled": return .updateScheduled(ScheduledUpdate(obj["scheduled"]))
            case "updateSchedule":
                let ok = obj["ok"] as? Bool ?? false
                return .updateSchedule(ok ? ScheduledUpdate(obj["scheduled"]) : nil,
                                       error: ok ? nil : (obj["error"] as? String ?? "The update couldn't be scheduled."))
            case "updateUnschedule": return .updateUnschedule(cancelled: obj["cancelled"] as? Bool ?? false)
            case "keepAwake":
                guard let state = MacKeepAwake(obj["state"] as? [String: Any] ?? [:]) else { return .unknown }
                return .keepAwake(state)
            case "keepAwakeSet":
                let ok = obj["ok"] as? Bool ?? false
                return .keepAwakeSet(MacKeepAwake(obj["state"] as? [String: Any] ?? [:]),
                                     error: ok ? nil : (obj["error"] as? String ?? "That change didn't go through."))
            case "disk":
                return .disk(MacDisk(obj["state"] as? [String: Any] ?? [:]))
            case "diskClean":
                let ok = obj["ok"] as? Bool ?? false
                return .diskClean((obj["state"] as? [String: Any]).map(MacDisk.init),
                                  error: ok ? nil : (obj["error"] as? String ?? "The cleanup didn't start."))
            case "power":
                return .power(MacPower(obj["state"] as? [String: Any] ?? [:]))
            case "launchLpm":
                let ok = obj["ok"] as? Bool ?? false
                return .launchLpm(error: ok ? nil : (obj["error"] as? String ?? "lpm didn't start."))
            case "lockScreen", "sleepNow", "sleepWhenIdle":
                guard let action = MacPower.Action(rawValue: t) else { return .unknown }
                let ok = obj["ok"] as? Bool ?? false
                return .powerSet(action, state: (obj["state"] as? [String: Any]).map(MacPower.init),
                                 error: ok ? nil : (obj["error"] as? String ?? action.failure))
            case "pong": return .pong
            default: return .unknown
            }
        }
    }
}

struct AutomationJob: Identifiable {
    let id: String
    let project: String
    let valid: Bool
    let source: String
    let error: String
    let label: String
    let emoji: String
    let enabled: Bool
    let duplicate: Bool
    let runKind: String
    /// What the job runs, in one piece: the prompt, the command, or the action's
    /// name. Older servers omit it.
    let summary: String
    let scheduleMode: String
    // The five-field line of a `cron` schedule, as written; empty otherwise.
    let cron: String
    let everySecs: Int
    let atMinutes: Int
    let days: [String]
    // Randomized timing, absent on a schedule that fires at a fixed point:
    // `everyMaxSecs` and `untilMinutes` open the schedule into a range the run
    // time is drawn from, `times` puts several runs in that window, and
    // `pickDays` uses only some of `days` each week.
    let everyMaxSecs: Int
    let untilMinutes: Int?
    let times: Int
    let pickDays: Int
    // Further fixed times, and days that aren't weekdays: dates of the month
    // (with each month's last day), a position in the month ("first" "mon"),
    // or one-off calendar dates. An interval held to some hours carries
    // `fromMinutes`..`untilMinutes` and its `days`. Older servers omit them all.
    let alsoAtMinutes: [Int]
    let monthDays: [Int]
    let lastDay: Bool
    let shortMonths: String
    let nth: String
    let nthOf: String
    let onDates: [String]
    let fromMinutes: Int?
    /// An event's schedule: what starts the job ("ciFailed", "serviceCrashed",
    /// "agentFinished", "prReviewed", "prOpened", "mailReceived", "issueLabeled",
    /// "issueAssigned"), the names it listens to, an email's Gmail search and
    /// account, an issue's labels, tracker and Linear team, and "commit" or "day".
    /// Older Macs never send one.
    let eventOn: String
    let eventBranches: [String]
    let eventServices: [String]
    let eventFrom: [String]
    let eventSearch: String
    let eventAccount: String
    let eventLabels: [String]
    let eventTracker: String
    let eventTeam: String
    let eventAtMost: String
    let lastRunAt: Int?
    let lastResult: String
    /// What the last run said about itself (a failure's reason, or the head of
    /// its output) and how long it ran. Older Macs omit both.
    let lastNote: String?
    let lastDurationSecs: Int?
    /// Whether the last run passed the job's own check, and the command that checked
    /// it. Absent for a run without one, and from older Macs.
    let lastVerified: Bool?
    let lastVerifyCommand: String
    /// How many of the last runs failed in a row, once there are several. Older
    /// Macs don't count.
    let failedStreak: AutomationStreak?
    /// When a run last found nothing on an automation that keeps such runs to itself.
    let quietAt: Int?
    /// Every automation is paused; this one starts again with the rest.
    let paused: AutomationsPause?
    let nextFireAt: Int?
    /// The one run left out while it stays on: when it was due, ahead or gone by.
    let skips: Int?
    let running: Bool
    let runningSince: Int?
    /// What a run is doing before its own work starts ("check" or "copy"), the
    /// copy it works in, and the project to carry it on in a terminal from.
    /// Older Macs omit them.
    let runningStep: String
    let runningInName: String
    let takeOverIn: String
    /// Each run going now, one per project. Nil when none is, and from older Macs.
    let liveRuns: [AutomationLiveRun]?
    /// Where the copy the last run left holds the next one up, until it's removed.
    /// Nil from older Macs, empty when nothing is held.
    let holds: [AutomationCopyHold]?
    /// Nil when its runs keep none, and from older Macs.
    let memory: AutomationMemory?
    let agent: String
    let model: String
    let effort: String
    // Which projects the job runs in. A project- or repo-layer job carries its one
    // owning project; a global-layer job collapses to a single row whose `targets`
    // are every project it covers ([] when it is standalone).
    let targets: [String]
    /// The `targets` it is paused in because their project is archived.
    let archivedTargets: [String]
    let targetCount: Int
    let runningCount: Int
    let standalone: Bool
    /// Runs that landed since this automation was last read, folded across every
    /// project it runs in. Older servers omit it, which reads as nothing new.
    let unread: Int
    /// Where they landed, by project. Nil when the Mac only adds them up.
    let unreadIn: [String: Int]?
    /// The question the automation is waiting on the user to answer: the one
    /// holding it up, or else the first asked under a key.
    let ask: AutomationAsk?
    /// Every question it waits on. Older Macs send only `ask`.
    let asks: [AutomationAsk]
    /// The computers that may run it, best first; the first one that's on
    /// runs it. Empty on a job every computer that has it runs.
    let machines: [AutomationMachine]
    /// After `machines`, any other computer that has it and is on.
    let anyMachine: Bool

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        project = o["project"] as? String ?? ""
        valid = o["valid"] as? Bool ?? false
        source = o["source"] as? String ?? ""
        error = o["error"] as? String ?? ""
        label = o["label"] as? String ?? ""
        emoji = o["emoji"] as? String ?? ""
        enabled = o["enabled"] as? Bool ?? false
        duplicate = o["duplicate"] as? Bool ?? false
        runKind = o["runKind"] as? String ?? ""
        summary = o["description"] as? String ?? ""
        let schedule = o["schedule"] as? [String: Any] ?? [:]
        scheduleMode = schedule["mode"] as? String ?? ""
        cron = schedule["cron"] as? String ?? ""
        everySecs = schedule["everySecs"] as? Int ?? 0
        atMinutes = schedule["atMinutes"] as? Int ?? 0
        days = schedule["days"] as? [String] ?? []
        everyMaxSecs = schedule["everyMaxSecs"] as? Int ?? 0
        untilMinutes = schedule["untilMinutes"] as? Int
        times = schedule["times"] as? Int ?? 1
        pickDays = schedule["pickDays"] as? Int ?? 0
        alsoAtMinutes = schedule["alsoAtMinutes"] as? [Int] ?? []
        monthDays = schedule["monthDays"] as? [Int] ?? []
        lastDay = schedule["lastDay"] as? Bool ?? false
        shortMonths = schedule["shortMonths"] as? String ?? ""
        nth = schedule["nth"] as? String ?? ""
        nthOf = schedule["nthOf"] as? String ?? ""
        onDates = schedule["onDates"] as? [String] ?? []
        fromMinutes = schedule["fromMinutes"] as? Int
        eventOn = schedule["on"] as? String ?? ""
        eventBranches = schedule["branches"] as? [String] ?? []
        eventServices = schedule["services"] as? [String] ?? []
        eventFrom = schedule["from"] as? [String] ?? []
        eventSearch = schedule["search"] as? String ?? ""
        eventAccount = schedule["account"] as? String ?? ""
        eventLabels = schedule["labels"] as? [String] ?? []
        eventTracker = schedule["tracker"] as? String ?? ""
        eventTeam = schedule["team"] as? String ?? ""
        eventAtMost = schedule["atMost"] as? String ?? ""
        lastRunAt = o["lastRunAt"] as? Int
        lastResult = o["lastResult"] as? String ?? ""
        lastNote = (o["lastNote"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        lastDurationSecs = o["lastDurationSecs"] as? Int
        lastVerified = o["lastVerified"] as? Bool
        lastVerifyCommand = o["lastVerifyCommand"] as? String ?? ""
        failedStreak = AutomationStreak(o["failedStreak"])
        quietAt = o["quietAt"] as? Int
        paused = AutomationsPause(o["paused"])
        nextFireAt = o["nextFireAt"] as? Int
        skips = o["skips"] as? Int
        running = o["running"] as? Bool ?? false
        runningSince = o["runningSince"] as? Int
        runningStep = o["runningStep"] as? String ?? ""
        runningInName = o["runningInName"] as? String ?? ""
        takeOverIn = o["takeOverIn"] as? String ?? ""
        liveRuns = (o["liveRuns"] as? [[String: Any]])?.map(AutomationLiveRun.init)
        holds = (o["holds"] as? [[String: Any]])?.map(AutomationCopyHold.init)
        memory = AutomationMemory(o["memory"])
        agent = o["agent"] as? String ?? ""
        model = o["model"] as? String ?? ""
        effort = o["effort"] as? String ?? ""
        unread = o["unread"] as? Int ?? 0
        unreadIn = (o["unreadIn"] as? [[String: Any]]).map { rows in
            Dictionary(rows.map { ($0["project"] as? String ?? "", $0["count"] as? Int ?? 0) }) { $0 + $1 }
        }
        targets = o["targets"] as? [String] ?? []
        archivedTargets = o["archivedTargets"] as? [String] ?? []
        targetCount = o["targetCount"] as? Int ?? 0
        runningCount = o["runningCount"] as? Int ?? 0
        standalone = o["standalone"] as? Bool ?? false
        ask = AutomationAsk(o["ask"]).flatMap { $0.isOpen ? $0 : nil }
        asks = (o["asks"] as? [Any])?.compactMap(AutomationAsk.init).filter(\.isOpen)
            ?? (ask.map { [$0] } ?? [])
        machines = (o["machines"] as? [[String: Any]] ?? []).map(AutomationMachine.init)
        anyMachine = o["anyMachine"] as? Bool ?? false
    }

    var key: String { runProject + "\n" + id }
    var displayName: String { label.isEmpty ? id : label }
    /// A question without a key is waiting, so the next run holds back.
    var held: Bool { asks.contains { $0.holdsJob } }

    /// The projects this job runs in — none when it is standalone. Older servers
    /// omit `targets`, in which case the job's own project stands for it.
    var runsIn: [String] {
        if standalone { return [] }
        if !targets.isEmpty { return targets }
        return project.isEmpty ? [] : [project]
    }

    /// Every folder the job runs in, keyed the way the Mac keys run state: a
    /// standalone job's is the sentinel "" (the home folder).
    var runTargets: [String] { standalone ? [""] : runsIn }

    /// The one project to address this job by — history, live output and the
    /// editor all resolve per project, and a global-layer row carries only its
    /// `targets`, never a `project` of its own.
    var runProject: String { runTargets.first ?? "" }
}

/// A computer an automation runs on, named as the Mac knows it.
struct AutomationMachine: Identifiable, Equatable {
    let id: String
    let name: String
    let here: Bool
    /// Whose clock its automations run by. Nil until it has said, and from older Macs.
    let timeZone: AutomationZone?

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        name = o["name"] as? String ?? ""
        here = o["here"] as? Bool ?? false
        timeZone = AutomationZone(o["timeZone"])
    }

    init(id: String, name: String, here: Bool, timeZone: AutomationZone? = nil) {
        self.id = id
        self.name = name
        self.here = here
        self.timeZone = timeZone
    }
}

struct AutomationHistoryEntry: Identifiable {
    let at: Int
    let result: String
    let count: Int
    let copy: String
    let output: String
    let durationSecs: Int?
    let costUsd: Double?
    let question: String
    let session: String
    let resumed: String
    let follows: Int?
    let compacted: Bool
    /// Whether the job's after-the-run check passed. nil means the job declares
    /// no check, or there was no live run to check — unverified, not failed.
    let verified: Bool?
    /// What that check said, the command as it ran and how it exited. A check that
    /// never ended by itself has no exit code, and an older Mac sends neither that
    /// nor the command.
    let verifyOutput: String
    let verifyCommand: String
    let verifyExitCode: Int?
    /// The run landed after this automation was last read.
    let unread: Bool
    /// What the run asked the user, with how each question ended.
    let asks: [AutomationAsk]
    /// The question this entry's message answered — the entry that asked shows
    /// the answer, so it isn't repeated as a message.
    let answerTo: String
    /// The computer that made this run when it wasn't this Mac.
    let ranOn: String
    /// The automation's onAnswer command, run for the keyed question in `asks`.
    let onAnswer: Bool
    /// "CI failed on main", when it wasn't its schedule. Empty from older Macs.
    let startedBy: String
    /// The project whose terminal can go on with the conversation, or empty.
    let terminalIn: String

    init(_ o: [String: Any]) {
        at = o["at"] as? Int ?? 0
        ranOn = o["ranOn"] as? String ?? ""
        onAnswer = o["onAnswer"] as? Bool ?? false
        startedBy = o["startedBy"] as? String ?? ""
        terminalIn = o["terminalIn"] as? String ?? ""
        asks = (o["asks"] as? [Any] ?? []).compactMap(AutomationAsk.init)
        answerTo = o["answerTo"] as? String ?? ""
        result = o["result"] as? String ?? ""
        count = o["count"] as? Int ?? 1
        verified = o["verified"] as? Bool
        verifyOutput = o["verifyOutput"] as? String ?? ""
        verifyCommand = o["verifyCommand"] as? String ?? ""
        verifyExitCode = o["verifyExitCode"] as? Int
        copy = o["copy"] as? String ?? ""
        output = o["output"] as? String ?? ""
        durationSecs = o["durationSecs"] as? Int
        costUsd = (o["costUsd"] as? NSNumber)?.doubleValue
        question = o["question"] as? String ?? ""
        session = o["session"] as? String ?? ""
        resumed = o["resumed"] as? String ?? ""
        follows = o["follows"] as? Int
        compacted = o["compacted"] as? Bool ?? false
        unread = o["unread"] as? Bool ?? false
    }

    var id: Int { at }

    /// The entry asked the user something that's still unanswered.
    var waiting: Bool { asks.contains { $0.isOpen } }

    /// The run finished, but its own check of the work didn't pass.
    var checkFailed: Bool { result == "completed" && verified == false }
}

struct AutomationLiveOutput: Equatable {
    let startedAt: Int
    let text: String

    init?(_ o: [String: Any]?) {
        guard let o else { return nil }
        startedAt = o["startedAt"] as? Int ?? 0
        text = o["text"] as? String ?? ""
    }
}

/// Which surface currently owns (renders live + drives the size of) a terminal.
/// A terminal is controllable in exactly one place at a time; when the desktop
/// (or another phone) owns it, this phone shows a "take control" placeholder.
/// `kind` is "window" or "mobile"; equality is on (kind, id).
struct ControlOwner: Equatable {
    let kind: String
    let id: String
    let label: String

    /// Parses the `owner` field (an object, or null when nobody owns it).
    init?(_ o: Any?) {
        guard let d = o as? [String: Any] else { return nil }
        kind = d["kind"] as? String ?? ""
        id = d["id"] as? String ?? ""
        label = d["label"] as? String ?? ""
    }
}

struct Project: Identifiable {
    let name: String
    let label: String
    /// A few lines on what the project is for, with the links to its ticket or
    /// thread; empty when none is set.
    private(set) var about: String
    let running: Bool
    let isRemote: Bool
    /// The server an SSH project runs on, as its config names it; nil for any other
    /// project, and from an older Mac.
    let sshHost: String?
    /// Only part of a project yet: a synced copy whose first sync isn't through.
    let unfinishedSync: UnfinishedSync?
    /// On a copy that is still being set up on the Mac; nil once it's through.
    let setup: CopySetup?
    // The project this is a duplicate of; empty for originals. Drives whether the
    // phone offers "Remove" (only duplicates, whose folders are deleted on remove).
    let parentName: String
    // A duplicate made as a linked git worktree rather than a folder copy.
    let worktree: Bool
    // The branch lpm made for a worktree started from an issue; nil for any other.
    let worktreeBranch: String?
    // The status a person set on this project, distinct from statusEntries
    // (what the agent is doing). Absent when none is set.
    private(set) var workStatus: WorkStatus?
    // The project's own auto pull choice; nil follows its parent or the Mac's
    // setting (see autoPullEnabled).
    private(set) var autoPull: Bool?
    // How far apart each copy's ports sit, on the original and on every copy of
    // it; nil while the copies share the original's ports.
    private(set) var copyPorts: Int?
    // On a copy with its own ports: how far its ports moved.
    private(set) var portOffset: Int?
    // The project's own Claude account keys; neither set follows its parent or
    // the main accounts.
    private(set) var claude: ClaudeOwnChoice
    // The project's own Codex account: "" is the main login, nil follows its
    // parent or the main login.
    private(set) var codexAccount: String?
    private(set) var statusEntries: [StatusEntry]
    // Finished agents already opened, kept until archived. Empty from a Mac
    // without "agentArchive".
    private(set) var seenEntries: [StatusEntry]
    /// The terminals whose agent has something scheduled, which it starts on by itself.
    private(set) var scheduledPanes: [String]
    let services: [Service]      // currently running
    private(set) var allServices: [Service]   // every configured service
    private(set) var profiles: [Profile]
    let activeProfile: String
    // The profile it last started with; empty when none was picked, or from an older Mac.
    let lastProfile: String
    private(set) var actions: [Action]
    /// Actions the Mac left out for a config problem, each naming its problem.
    let actionErrors: [String]
    /// Why the repo's .lpm.yml doesn't load; nil while it does, or from an older Mac.
    let repoConfigError: RepoConfigError?
    /// Where its folder was, while it's moved or deleted outside lpm; nil while it's there.
    let folderGone: String?
    let zones: [Zone]
    /// Why the Mac couldn't read the project's YAML; nil while it parses. The rest
    /// of the entry is then empty, so the phone shows the error instead.
    let configError: String?

    var id: String { name }
    var isDuplicate: Bool { !parentName.isEmpty }
    /// The desktop offers the Status menu on every local project.
    var canHaveWorkStatus: Bool { !isRemote }
    /// Some agent reports here, a seen one included.
    var hasAgentStatus: Bool { !statusEntries.isEmpty || !seenEntries.isEmpty }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        label = Wire.label(o, fallback: "name")
        about = (o["about"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        running = o["running"] as? Bool ?? false
        isRemote = o["isRemote"] as? Bool ?? false
        sshHost = o["sshHost"] as? String
        unfinishedSync = UnfinishedSync(o["unfinishedSync"] as? [String: Any])
        setup = CopySetup(o["setup"] as? [String: Any])
        parentName = o["parentName"] as? String ?? ""
        worktree = o["worktree"] as? Bool ?? false
        worktreeBranch = o["worktreeBranch"] as? String
        workStatus = (o["workStatus"] as? [String: Any]).flatMap(WorkStatus.init)
        autoPull = o["autoPull"] as? Bool
        copyPorts = o["copyPorts"] as? Int
        portOffset = o["portOffset"] as? Int
        claude = ClaudeOwnChoice(o)
        codexAccount = o["codexAccount"] as? String
        statusEntries = (o["statusEntries"] as? [[String: Any]] ?? []).map(StatusEntry.init)
        seenEntries = (o["seenEntries"] as? [[String: Any]] ?? []).map(StatusEntry.init)
        scheduledPanes = o["scheduledPanes"] as? [String] ?? []
        services = (o["services"] as? [[String: Any]] ?? []).map(Service.init)
        allServices = (o["allServices"] as? [[String: Any]] ?? []).map(Service.init)
        profiles = (o["profiles"] as? [[String: Any]] ?? []).map(Profile.init)
        activeProfile = o["activeProfile"] as? String ?? ""
        lastProfile = o["lastProfile"] as? String ?? ""
        actions = (o["actions"] as? [[String: Any]] ?? []).map(Action.init)
        actionErrors = o["actionErrors"] as? [String] ?? []
        repoConfigError = RepoConfigError(o["repoConfigError"] as? [String: Any])
        folderGone = (o["folderGone"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        zones = (o["zones"] as? [[String: Any]] ?? []).map(Zone.init)
        configError = (o["configError"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    /// A copy with fresh status — used by the status-changed push, which must not
    /// erase the project's services/actions (a partial dict rebuild would).
    /// `scheduled` stays as it was when nil.
    func withStatus(_ entries: [StatusEntry], seen: [StatusEntry], scheduled: [String]? = nil) -> Project {
        var copy = self
        copy.statusEntries = entries
        copy.seenEntries = seen
        if let scheduled { copy.scheduledPanes = scheduled }
        return copy
    }

    /// A copy wearing a status the phone has asked for but the Mac hasn't
    /// confirmed yet, so the row changes under the thumb rather than after the
    /// round trip. The projects push replaces it with what was written.
    func withWorkStatus(_ status: WorkStatus?) -> Project {
        var copy = self
        copy.workStatus = status
        return copy
    }

    /// A copy without what the phone just deleted from its config, until the Mac
    /// writes that.
    func without(_ kind: ConfigDelete.Kind, _ key: String) -> Project {
        var copy = self
        switch kind {
        case .service: copy.allServices.removeAll { $0.name == key }
        case .profile: copy.profiles.removeAll { $0.name == key }
        case .action: copy.actions.removeAll { $0.name == key }
        }
        return copy
    }

    /// A copy with that config's services, profiles and actions.
    func withConfig(of other: Project) -> Project {
        var copy = self
        copy.allServices = other.allServices
        copy.profiles = other.profiles
        copy.actions = other.actions
        return copy
    }

    /// A copy wearing the About the phone just saved, until the projects push
    /// brings back what the Mac wrote.
    func withAbout(_ text: String) -> Project {
        var copy = self
        copy.about = text
        return copy
    }

    /// A copy wearing the auto pull choice the phone just made, until the
    /// projects push brings back what the Mac wrote.
    func withAutoPull(_ value: Bool?) -> Project {
        var copy = self
        copy.autoPull = value
        return copy
    }

    /// A copy wearing the Claude account keys the phone just chose, until the
    /// projects push brings back what the Mac wrote.
    func withClaude(_ own: ClaudeOwnChoice) -> Project {
        var copy = self
        copy.claude = own
        return copy
    }

    /// A copy wearing the Codex account the phone just chose, until the projects
    /// push brings back what the Mac wrote.
    func withCodexAccount(_ account: String?) -> Project {
        var copy = self
        copy.codexAccount = account
        return copy
    }

    /// A copy wearing the copies' ports the phone just chose, until the projects
    /// push brings back what the Mac wrote.
    func withCopyPorts(_ step: Int?) -> Project {
        var copy = self
        copy.copyPorts = step
        if step == nil { copy.portOffset = nil }
        return copy
    }
}

/// A project action the phone can run (mirrors the Rust ActionInfo). `name` may be
/// a composite `parent:child` path; `children` nest into submenus. A leaf (no
/// children) is runnable; a node with children is a menu.
struct Action: Identifiable {
    let name: String
    let label: String
    let emoji: String
    let type: String   // terminal | command | background | app | ""
    let display: String
    // The layer of the zone `display` names; empty means its first.
    let layer: String
    let position: Double?
    // The desktop's button color: a named accent ("cyan", "claude-deep") or a hex.
    let color: String
    // A group's split-button child: a child key, or "last-used".
    let primary: String
    // A group's own command: its split button's face runs it (the desktop's
    // `cmd` beside nested `actions`). Empty on a plain menu.
    let cmd: String
    // Show a confirmation before running (destructive/irreversible commands).
    let confirm: Bool
    // User-supplied values substituted into the command as {{key}} before running.
    let inputs: [ActionInput]
    // The task for the agent `cmd` opens, submitted once it's ready.
    let prompt: String
    // The card a long press shows, when the action has one.
    let popup: ActionPopupInfo?
    // The page a tap opens full screen in place of running `cmd`.
    let app: ActionAppInfo?
    let children: [Action]
    // The ports it listens on.
    let ports: [Int]

    var id: String { name }
    var isRunnable: Bool { children.isEmpty }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        let lbl = o["label"] as? String ?? ""
        label = lbl.isEmpty ? name : lbl
        ports = o["port"] as? [Int] ?? []
        emoji = o["emoji"] as? String ?? ""
        type = o["type"] as? String ?? ""
        display = o["display"] as? String ?? ""
        layer = o["layer"] as? String ?? ""
        position = (o["position"] as? NSNumber)?.doubleValue
        color = o["color"] as? String ?? ""
        primary = o["primary"] as? String ?? ""
        cmd = o["cmd"] as? String ?? ""
        confirm = o["confirm"] as? Bool ?? false
        inputs = (o["inputs"] as? [[String: Any]] ?? []).map(ActionInput.init)
        prompt = o["prompt"] as? String ?? ""
        popup = ActionPopupInfo(o["popup"])
        app = ActionAppInfo(o["app"])
        children = (o["children"] as? [[String: Any]] ?? []).map(Action.init)
    }

    /// All runnable leaves under this action, depth-first (self if it's a leaf).
    var runnableLeaves: [Action] {
        isRunnable ? [self] : children.flatMap { $0.runnableLeaves }
    }

    /// Non-terminal actions (background or the default headless type) run on the Mac
    /// and stream their logs back for the phone to poll; terminal/command actions
    /// relay to the Mac's terminal flow.
    var runsInBackground: Bool { type != "terminal" && type != "command" }
}

/// One declared input for an action (mirrors the Rust ActionInputInfo). `key` names
/// the `{{key}}` token substituted into the command.
struct ActionInput: Identifiable {
    let key: String
    let label: String
    let type: String   // "text" | "radio" | "password" (the Mac's input kinds)
    let required: Bool
    let placeholder: String
    let defaultValue: String
    let options: [ActionInputOption]

    var id: String { key }
    var isSelect: Bool { (type == "radio" || type == "select") && !options.isEmpty }
    var isSecret: Bool { type == "password" }

    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        let lbl = o["label"] as? String ?? ""
        label = lbl.isEmpty ? key : lbl
        type = o["type"] as? String ?? ""
        required = o["required"] as? Bool ?? false
        placeholder = o["placeholder"] as? String ?? ""
        defaultValue = o["default"] as? String ?? ""
        options = (o["options"] as? [[String: Any]] ?? []).map(ActionInputOption.init)
    }
}

struct ActionInputOption: Identifiable {
    let label: String
    let value: String
    var id: String { value }
    init(_ o: [String: Any]) {
        value = o["value"] as? String ?? ""
        let lbl = o["label"] as? String ?? ""
        label = lbl.isEmpty ? value : lbl
    }
}

/// A background action run's live output + terminal status, polled from the Mac
/// (mirrors the Rust BgRunSnapshot).
struct ActionBgOutput {
    let runId: String
    let project: String
    let label: String
    let startedAt: Int
    let text: String
    let running: Bool
    let success: Bool
    let error: String
    /// What its tests came to, once it ended, when it ran some.
    let tests: TestReport?
    /// The folder it ran in; empty until it ended.
    let cwd: String

    init?(_ o: [String: Any]?) {
        guard let o else { return nil }
        runId = o["runId"] as? String ?? ""
        project = o["project"] as? String ?? ""
        label = o["label"] as? String ?? ""
        startedAt = o["startedAt"] as? Int ?? 0
        text = o["text"] as? String ?? ""
        running = o["running"] as? Bool ?? false
        success = o["success"] as? Bool ?? false
        error = o["error"] as? String ?? ""
        tests = running ? nil : TestReport(o["tests"] as? [String: Any])
        cwd = o["cwd"] as? String ?? ""
    }
}

/// What the phone knows about a background run at start time (before its first
/// poll returns), so the run is listable/openable immediately.
struct BackgroundRunInfo: Identifiable {
    let runId: String
    let project: String
    let label: String
    let startedAt: Int
    var id: String { runId }
}

/// A background run summary from the `backgroundRuns` list (for reconnect re-attach).
struct BackgroundRunSummary: Identifiable {
    let runId: String
    let label: String
    let startedAt: Int
    let running: Bool
    let success: Bool
    let error: String

    var id: String { runId }
    init(_ o: [String: Any]) {
        runId = o["runId"] as? String ?? ""
        label = o["label"] as? String ?? ""
        startedAt = o["startedAt"] as? Int ?? 0
        running = o["running"] as? Bool ?? false
        success = o["success"] as? Bool ?? false
        error = o["error"] as? String ?? ""
    }
}

/// A sidebar folder (groups.json). `members` are project names contained in it.
/// Named ProjectFolder to avoid colliding with SwiftUI's built-in `Group`.
struct ProjectFolder: Identifiable {
    let id: String
    let name: String
    let collapsed: Bool
    let members: [String]

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        name = o["name"] as? String ?? "Folder"
        collapsed = o["collapsed"] as? Bool ?? false
        members = o["members"] as? [String] ?? []
    }
}

struct Service: Identifiable {
    let name: String
    // The port this project runs it on.
    let port: Int
    // The port as the config writes it, on a copy whose ports moved; nil when
    // it runs where the config says.
    let configPort: Int?
    // The command as the config writes it.
    let configCmd: String
    // One system or another runs its own command in place of `configCmd`.
    let hasSystemCmd: Bool
    // This computer runs such a command of its own.
    let runsSystemCmd: Bool
    // A started service whose command ended; `exitCode` is nil when the shell
    // couldn't say how.
    let exited: Bool
    let exitCode: Int?
    // Set to start again when it crashes; nil from a Mac that can't do that.
    let restart: Bool?
    let restarting: ServiceRestarting?
    // How many times the Mac started it again before leaving it crashed.
    let gaveUpAfter: Int?
    var id: String { name }
    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        port = o["port"] as? Int ?? 0
        configPort = o["configPort"] as? Int
        configCmd = o["configCmd"] as? String ?? o["cmd"] as? String ?? ""
        hasSystemCmd = ["cmdMacos", "cmdLinux", "cmdWindows"].contains { o[$0] is String }
        runsSystemCmd = o["configCmd"] is String
        exited = o["exited"] as? Bool ?? false
        exitCode = o["exitCode"] as? Int
        restart = o["restart"] as? Bool
        restarting = (o["restarting"] as? [String: Any]).map(ServiceRestarting.init)
        gaveUpAfter = o["gaveUpAfter"] as? Int
    }
}

/// A named bundle of services (mirrors the desktop ProfileInfo). Starting a profile
/// runs exactly its listed services.
struct Profile: Identifiable {
    let name: String
    let services: [String]
    var id: String { name }
    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        services = o["services"] as? [String] ?? []
    }
}

/// One level of the Mac folder browser (mirrors the Rust `DirListing`): the folder
/// listed, its parent (nil at the filesystem root), and the immediate subfolders.
struct DirListing {
    let path: String
    let parent: String?
    let dirs: [String]

    init(_ o: [String: Any]) {
        path = o["path"] as? String ?? ""
        parent = o["parent"] as? String
        dirs = o["dirs"] as? [String] ?? []
    }
}

/// One `~/.ssh/config` host (mirrors the Rust `SshConfigHost`) offered when
/// creating an SSH-backed project. `port` is 0 and the string fields empty when
/// the host omits them.
struct SshHostInfo: Identifiable {
    let name: String
    let hostName: String
    let user: String
    let port: Int
    let identityFile: String

    var id: String { name }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        hostName = o["hostName"] as? String ?? ""
        user = o["user"] as? String ?? ""
        port = o["port"] as? Int ?? 0
        identityFile = o["identityFile"] as? String ?? ""
    }
}

struct TerminalInfo: Identifiable, Hashable {
    let id: String
    // The desktop tab's own identity, the same across the new ids a restart or a
    // move to another Claude account gives it; the id from an older server.
    let tabKey: String
    let label: String
    let project: String
    let cols: Int
    let rows: Int
    let remote: Bool
    let pinned: Bool
    let emoji: String
    // The AI CLI this terminal runs (e.g. "claude"), as detected by the desktop;
    // empty for a plain shell or an older server.
    let cli: String
    // That agent quit or crashed, and the tab is back at its shell.
    let agentEnded: Bool
    // The project action that opened the tab; empty for any other and from an older server.
    let action: String
    // What the desktop's tab menu offers for this tab; false from an older server.
    let canFork: Bool
    let canForkCopy: Bool
    let canContinueIn: Bool
    let canTitle: Bool
    // Waits for its agent to finish, then closes by itself.
    let closesWhenDone: Bool
    // The tab menu's Claude Account, for a Claude tab on a Mac with "tabAccount":
    // the account the tab runs as.
    let canSwitchAccount: Bool
    let claudeAccount: String?
    // A Codex tab: the account it runs as. Nil from an older Mac.
    let codexAccount: String?
    // While the tab moves to another account: that account's name, and the
    // terminal the tab ran before, which a screen showing it follows here.
    let switchingTo: String?
    let switchedFrom: String?
    // A Claude tab whose turn stopped at a usage limit, while that still holds.
    let limitStop: LimitStop?
    // What a plain shell runs or last ran; nil when nothing did, and from an older Mac.
    let ran: TabCommand?
    // Where the tab's chat and its forks part; none from an older server.
    let forks: [ConversationForkMark]
    // On a forked session: its number among the forks of its conversation, shown in
    // front of its name.
    let fork: Int?

    /// The Mac keeps a pinned tab open until it is unpinned, whoever asks.
    var closable: Bool { !pinned }

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        tabKey = (o["tabKey"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? id
        // The desktop tab name; falls back to the id for older servers.
        label = Wire.label(o, fallback: "id")
        project = o["project"] as? String ?? ""
        cols = o["cols"] as? Int ?? 80
        rows = o["rows"] as? Int ?? 24
        remote = o["remote"] as? Bool ?? false
        pinned = o["pinned"] as? Bool ?? false
        emoji = o["emoji"] as? String ?? ""
        cli = o["cli"] as? String ?? ""
        agentEnded = o["agentEnded"] as? Bool ?? false
        action = o["action"] as? String ?? ""
        canFork = o["canFork"] as? Bool ?? false
        canForkCopy = o["canForkCopy"] as? Bool ?? false
        canContinueIn = o["canContinueIn"] as? Bool ?? false
        canTitle = o["canTitle"] as? Bool ?? false
        closesWhenDone = o["closesWhenDone"] as? Bool ?? false
        canSwitchAccount = o["canSwitchAccount"] as? Bool ?? false
        claudeAccount = o["claudeAccount"] as? String
        codexAccount = o["codexAccount"] as? String
        switchingTo = o["switchingTo"] as? String
        switchedFrom = o["switchedFrom"] as? String
        limitStop = LimitStop(o["limitStop"] as? [String: Any])
        ran = TabCommand(o["ran"] as? [String: Any])
        forks = ConversationForkMark.list(o["forks"])
        fork = o["fork"] as? Int
    }

    var agentRunning: Bool { !cli.isEmpty && !agentEnded }
}

/// One recalled message (mirrors the Rust HistoryRow). Drafts are filtered out by
/// the UI; only sent prompts are offered for recall.
struct HistoryRow: Identifiable {
    let id: String
    let text: String
    let terminalLabel: String
    let isDraft: Bool

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        text = o["text"] as? String ?? ""
        terminalLabel = o["terminalLabel"] as? String ?? ""
        isDraft = o["isDraft"] as? Bool ?? false
    }
}

/// One @-mention target: a project file/dir (relative path the agent resolves).
/// `changed` marks a git working-tree change, surfaced first in the menu.
struct MentionEntry: Identifiable {
    let path: String
    let dir: Bool
    let changed: Bool

    var id: String { path }

    init(_ o: [String: Any]) {
        path = o["path"] as? String ?? ""
        dir = o["dir"] as? Bool ?? false
        changed = o["changed"] as? Bool ?? false
    }
}

/// One slash-command autocomplete entry (mirrors the Rust AgentCommand): a CLI
/// built-in, a project/user command discovered on disk, or one of the user's lpm
/// commands, which carries its list. A skill carries the folder it's filed in.
struct SlashCommand: Identifiable {
    let name: String        // no leading "/", e.g. "review" or "prompts:draftpr"
    let description: String
    let argumentHint: String
    let source: String      // builtin | project | user | lpm
    let folder: String?
    let scope: LpmCommandScope?
    /// Its runs in the last 30 days and when it last ran (unix millis); 0 when
    /// there were none, or from a Mac on an older lpm.
    let recentRuns: Int
    let lastRunAt: Int
    /// Leads a lone "/" as one of the user's most used.
    var mostUsed = false

    var id: String { "\(source):\(scope?.rawValue ?? ""):\(name)" }
    var isLpm: Bool { source == "lpm" }

    /// A row's tag, like the desktop's menu: a skill's folder (its last level),
    /// else its list. The agent's own commands have none, so the tags pick out
    /// what the user keeps.
    var tag: String? {
        if let last = folder?.split(separator: "/").last { return String(last) }
        switch source {
        case "lpm": return (scope ?? .global).title
        case "project": return LpmCommandScope.project.title
        case "user": return LpmCommandScope.global.title
        default: return nil
        }
    }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        description = o["description"] as? String ?? ""
        argumentHint = o["argumentHint"] as? String ?? ""
        source = o["source"] as? String ?? ""
        folder = o["folder"] as? String
        scope = (o["scope"] as? String).flatMap(LpmCommandScope.init(rawValue:))
        recentRuns = o["recentRuns"] as? Int ?? 0
        lastRunAt = o["lastRunAt"] as? Int ?? 0
    }

    init(_ skill: LpmCommand) {
        name = skill.name
        description = skill.description
        argumentHint = skill.argumentHint
        source = "lpm"
        folder = skill.folder
        scope = skill.scope
        recentRuns = skill.recentRuns
        lastRunAt = skill.lastRunAt ?? 0
    }
}

struct StatusEntry: Identifiable {
    let key: String
    let value: String // Running | Done | Waiting | Error
    let priority: Int
    let timestamp: Int
    // The terminal this status belongs to; empty when the reporting agent didn't
    // name one (older servers, or a status raised outside a pane).
    let paneID: String
    // What that terminal's tab is called, for a project whose terminals this phone
    // hasn't fetched.
    let tab: String
    // When the agent picked the turn up, carried across the states within it — 0
    // when the turn's start was never seen.
    let turnStart: Int
    // When the turn finished; 0 while it is still running.
    let endedAt: Int
    // When it was last opened; set only on a project's `seenEntries`.
    var seenAt: Int
    // On a Running whose turn stopped beside background shells and only waits for
    // them: when it stopped, and what each shell is doing. 0 and empty otherwise.
    let pausedAt: Int
    let shells: [String]

    var id: String { key }

    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        value = o["value"] as? String ?? ""
        priority = o["priority"] as? Int ?? 0
        timestamp = o["timestamp"] as? Int ?? 0
        paneID = o["paneID"] as? String ?? ""
        tab = o["tab"] as? String ?? ""
        turnStart = o["turnStart"] as? Int ?? 0
        endedAt = o["endedAt"] as? Int ?? 0
        seenAt = o["seenAt"] as? Int ?? 0
        pausedAt = o["pausedAt"] as? Int ?? 0
        shells = o["shells"] as? [String] ?? []
    }
}

/// One changed file in the working tree (mirrors the desktop git status row).
/// `status` is one of added | deleted | renamed | modified | untracked.
struct GitFile: Identifiable, Hashable {
    let path: String
    let status: String
    // Where a renamed file was, when git's answer says.
    let oldPath: String?
    let staged: Bool
    // Opaque change token from the server; may be absent on older servers (treated
    // as "changed" by the live-refresh comparison).
    let stamp: String

    var id: String { path }

    init(_ o: [String: Any]) {
        path = o["path"] as? String ?? ""
        status = o["status"] as? String ?? "modified"
        oldPath = o["oldPath"] as? String
        staged = o["staged"] as? Bool ?? false
        stamp = o["stamp"] as? String ?? ""
    }
}

/// The commits only a copy has: on no remote, and not in the project it was made
/// from. `offHead` counts those that what it has checked out doesn't have.
struct OnlyHere {
    let commits: Int
    let offHead: Int
    let stashes: Int
    /// The commit checked out; nil from a Mac that doesn't count stashes either.
    let head: String?
    /// The branch lpm made for a worktree, which can stay when it's removed; nil where
    /// there is none, or from a Mac that always deletes it.
    let branch: String?
    /// What the copy that has it is called, when a worktree was made from another copy.
    let branchIn: String?
    /// Those of the commits that go even when that branch stays.
    let offBranch: Int
    /// The files Git ignores, such as a .env, that its original doesn't have the same.
    let ignored: [String]

    /// The commits that stay where they are as long as the worktree's branch does.
    var branchCommits: Int { branch == nil ? 0 : commits - offBranch }

    /// The ones a merged pull request can answer for.
    var headCommits: Int { commits - offHead }

    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let commits = o["commits"] as? Int else { return nil }
        self.commits = commits
        offHead = o["offHead"] as? Int ?? 0
        stashes = o["stashes"] as? Int ?? 0
        head = (o["head"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        branch = (o["branch"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        branchIn = o["branchIn"] as? String
        offBranch = o["offBranch"] as? Int ?? 0
        ignored = o["ignored"] as? [String] ?? []
    }
}

/// A repository snapshot for the review screen: the branch and its relation to the
/// upstream, whether the GitHub CLI is available for PRs, and the changed files.
/// `isRepo` false is a valid snapshot (the project just isn't a git repo).
struct GitSnapshot {
    let isRepo: Bool
    // Git failed on a folder that has a repository, sent with `isRepo` false.
    let unreadable: Bool
    let branch: String
    let detached: Bool
    let hasUpstream: Bool
    let ahead: Int
    let behind: Int
    let defaultBranch: String
    // Commits on HEAD that aren't on the default branch, sent only for a
    // branch with no upstream; nil from a Mac that doesn't count them.
    let aheadOfDefault: Int?
    // The same for a branch with an upstream, so what a pull request of it would hold.
    let ownCommits: Int?
    // A copy's commits that go with it; nil for an original and from a Mac that
    // doesn't count them.
    let onlyHere: OnlyHere?
    let ghCli: Bool
    /// The repository's pull requests are on GitHub and the Mac has `gh` to ask it.
    let canReviewPrs: Bool
    let files: [GitFile]
    // Lines the changed files add and remove; nil from a Mac that doesn't count them.
    let linesAdded: Int?
    let linesRemoved: Int?
    let autoPulled: AutoPulled?
    // The issue the branch was started from, which its pull request closes.
    let issue: Int?
    // Conflicts a merge, a pull or a rebase left; nil when there are none.
    let merge: GitMergeState?

    init(_ o: [String: Any]) {
        isRepo = o["isRepo"] as? Bool ?? false
        unreadable = o["unreadable"] as? Bool ?? false
        branch = o["branch"] as? String ?? ""
        detached = o["detached"] as? Bool ?? false
        hasUpstream = o["hasUpstream"] as? Bool ?? false
        ahead = o["ahead"] as? Int ?? 0
        behind = o["behind"] as? Int ?? 0
        defaultBranch = o["defaultBranch"] as? String ?? ""
        aheadOfDefault = o["aheadOfDefault"] as? Int
        ownCommits = o["ownCommits"] as? Int
        onlyHere = OnlyHere(o["onlyHere"])
        ghCli = o["ghCli"] as? Bool ?? false
        canReviewPrs = o["canReviewPrs"] as? Bool ?? false
        files = (o["files"] as? [[String: Any]] ?? []).map(GitFile.init)
        linesAdded = o["linesAdded"] as? Int
        linesRemoved = o["linesRemoved"] as? Int
        autoPulled = AutoPulled(o["autoPulled"])
        issue = o["issue"] as? Int
        merge = GitMergeState(o["merge"])
    }
}

/// A single file's unified diff, ready for the review screen to parse and render.
struct GitDiffResult {
    let diff: String
    let binary: Bool
    let truncated: Bool
}

/// One file's result inside a `gitDiffs` batch reply. `error` set (and `result`
/// nil) means that file's diff couldn't be produced; otherwise `result` carries
/// the diff. Routed through the same apply path as a single `gitDiff` reply.
struct GitDiffEntry {
    let path: String
    let result: GitDiffResult?
    let error: String?

    init(_ o: [String: Any]) {
        path = o["path"] as? String ?? ""
        if let err = o["error"] as? String {
            result = nil
            error = err
        } else {
            result = GitDiffResult(diff: o["diff"] as? String ?? "",
                                   binary: o["binary"] as? Bool ?? false,
                                   truncated: o["truncated"] as? Bool ?? false)
            error = nil
        }
    }
}

/// A branch offered in the switch-branch sheet. `remote` is the remote name for a
/// remote-only branch (e.g. "origin") and empty for a local branch.
struct GitBranch: Identifiable, Hashable {
    let name: String
    let committerDate: String
    let remote: String
    /// How many commits origin's branch of this name has that this one lacks, told for
    /// the default branch.
    let behind: Int

    var id: String { remote.isEmpty ? name : remote + "/" + name }
    var isRemote: Bool { !remote.isEmpty }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        committerDate = o["committerDate"] as? String ?? (o["committerDate"] as? Int).map(String.init) ?? ""
        remote = o["remote"] as? String ?? ""
        behind = o["behind"] as? Int ?? 0
    }

    init(name: String, remote: String) {
        self.init(["name": name, "remote": remote])
    }
}

/// One enabled composer AI action (from `~/.lpm/composer-actions.json`). `icon` is
/// a stable key the phone maps to an SF Symbol; `id` is passed back as the
/// `transform` instruction source, `label` is the menu title.
struct ComposerAction: Identifiable {
    let id: String
    let icon: String
    let label: String
    let instruction: String

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        icon = o["icon"] as? String ?? ""
        label = o["label"] as? String ?? ""
        instruction = o["instruction"] as? String ?? ""
    }
}

/// One service in the logs viewer. `paneIndex` is the index to pass to
/// `serviceLogs` when the project is running (nil when stopped).
struct ServiceInfo: Identifiable {
    let name: String
    let paneIndex: Int?
    let running: Bool
    let cmd: String
    let port: Int
    // Ended while the project runs: the pane, and so its logs, stay.
    let exited: Bool
    let exitCode: Int?

    var id: String { name }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        paneIndex = o["paneIndex"] as? Int
        running = o["running"] as? Bool ?? false
        cmd = o["cmd"] as? String ?? ""
        port = o["port"] as? Int ?? 0
        exited = o["exited"] as? Bool ?? false
        exitCode = o["exitCode"] as? Int
    }
}

/// One message-history row for the paged history screen. `kind` is "sent" or
/// "draft"; `at`/`seq` form the keyset cursor for the next page. `favorite` and
/// `folder` are `var` so the screen can update them optimistically in place.
struct HistoryItem: Identifiable {
    let id: String
    let text: String
    let images: [String: String]
    let timestamp: Int
    var favorite: Bool
    var folder: String?
    let kind: String
    let project: String
    let at: Int
    let seq: Int
    /// The paired computer it was typed on (slug) and that computer's name; nil
    /// for the Mac's own messages.
    let machine: String?
    let machineName: String?
    /// How often it was sent among the prompts listed: one row stands for them all.
    let sends: Int

    var isDraft: Bool { kind == "draft" }
    var isFromOtherComputer: Bool { machine != nil }

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        text = o["text"] as? String ?? ""
        images = o["images"] as? [String: String] ?? [:]
        timestamp = o["timestamp"] as? Int ?? 0
        // A deleted message holds its other sends.
        let others = (o["others"] as? [[String: Any]] ?? []).map(HistoryItem.init)
        favorite = o["favorite"] as? Bool ?? false || others.contains(where: \.favorite)
        folder = o["folder"] as? String ?? others.lazy.compactMap(\.folder).first
        kind = o["kind"] as? String ?? "sent"
        project = o["project"] as? String ?? ""
        at = o["at"] as? Int ?? 0
        seq = o["seq"] as? Int ?? 0
        machine = o["machine"] as? String
        machineName = o["machineName"] as? String
        sends = o["sends"] as? Int ?? others.count + 1
    }
}

/// A message-history folder with its message count, for the history filter UI.
struct HistoryFolder: Identifiable {
    let id: String
    var name: String
    let count: Int

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        name = o["name"] as? String ?? "Folder"
        count = o["count"] as? Int ?? 0
    }
}

// MARK: agent usage stats
//
// Wire mirror of the desktop `AgentUsageStats` (src-tauri/agent_usage.rs, camelCase
// JSON). Token counts can reach the billions, so they're read as NSNumber.intValue
// (Int is 64-bit on every iOS device). See ../../PROTOCOL.md.

/// Reads an integer field that may be a large JSON number (bridged as NSNumber).
private func statInt(_ o: [String: Any], _ key: String) -> Int {
    (o[key] as? NSNumber)?.intValue ?? 0
}

/// One bucket of token counts. `inputTokens` ALREADY includes the cached input
/// (cacheCreation + cacheRead); `cacheCreation1hInputTokens ⊆ cacheCreationInputTokens`;
/// `reasoningTokens ⊆ outputTokens`; `totalTokens = inputTokens + outputTokens`. These
/// invariants drive the cache/reasoning shares.
struct UsageTokens: Equatable {
    let inputTokens: Int
    let cachedInputTokens: Int
    let cacheCreationInputTokens: Int
    let cacheCreation1hInputTokens: Int
    let cacheReadInputTokens: Int
    let outputTokens: Int
    let reasoningTokens: Int
    let totalTokens: Int

    init(_ o: [String: Any]) {
        inputTokens = statInt(o, "inputTokens")
        cachedInputTokens = statInt(o, "cachedInputTokens")
        cacheCreationInputTokens = statInt(o, "cacheCreationInputTokens")
        cacheCreation1hInputTokens = statInt(o, "cacheCreation1hInputTokens")
        cacheReadInputTokens = statInt(o, "cacheReadInputTokens")
        outputTokens = statInt(o, "outputTokens")
        reasoningTokens = statInt(o, "reasoningTokens")
        totalTokens = statInt(o, "totalTokens")
    }
}

/// Tokens aggregated under one key — a provider, a project, or a model. Model rows
/// carry their provider, and fast-mode usage arrives as its own row with `fast` set,
/// as does usage billed at the model's long-context rates with `longContext`.
struct UsageBreakdown: Identifiable {
    let key: String
    let label: String
    let sessions: Int
    let tokens: UsageTokens
    let provider: String?
    let fast: Bool
    let longContext: Bool

    var id: String { key + (fast ? "#fast" : "") + (longContext ? "#long" : "") }

    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        label = o["label"] as? String ?? ""
        sessions = statInt(o, "sessions")
        tokens = UsageTokens(o["tokens"] as? [String: Any] ?? [:])
        provider = o["provider"] as? String
        fast = o["fast"] as? Bool ?? false
        longContext = o["longContext"] as? Bool ?? false
    }
}

/// One day's token totals, split by provider, for the activity chart. `models`
/// prices the day on its own, for the Token activity widget.
struct UsageDaily: Identifiable {
    let date: String   // "YYYY-MM-DD"
    let claudeTokens: Int
    let codexTokens: Int
    let totalTokens: Int
    let models: [UsageDailyModel]

    var id: String { date }

    init(_ o: [String: Any]) {
        date = o["date"] as? String ?? ""
        claudeTokens = statInt(o, "claudeTokens")
        codexTokens = statInt(o, "codexTokens")
        totalTokens = statInt(o, "totalTokens")
        models = (o["models"] as? [[String: Any]] ?? []).map(UsageDailyModel.init)
    }
}

/// One model's tokens within a day; fast-mode and long-context usage arrive as
/// rows of their own, as in `AgentStats.models`.
struct UsageDailyModel {
    let provider: String
    let model: String
    let tokens: UsageTokens
    let fast: Bool
    let longContext: Bool

    init(_ o: [String: Any]) {
        provider = o["provider"] as? String ?? ""
        model = o["model"] as? String ?? ""
        tokens = UsageTokens(o["tokens"] as? [String: Any] ?? [:])
        fast = o["fast"] as? Bool ?? false
        longContext = o["longContext"] as? Bool ?? false
    }
}

/// One recent agent session (`startedAt`/`lastAt` are unix **milliseconds**, like
/// the desktop — the Rust side stores `timestamp_millis`).
struct UsageSession: Identifiable {
    let provider: String
    let project: String
    let model: String
    let startedAt: Int
    let lastAt: Int
    let tokens: UsageTokens
    /// What each of its models used, which prices it; empty from an older Mac.
    let models: [UsageDailyModel]
    /// The computer that ran it ("local" or a paired one's slug), set when
    /// several computers' sessions are listed together.
    let machine: String?

    var id: String { provider + "\n" + project + "\n" + model + "\n" + String(startedAt) }

    init(_ o: [String: Any]) {
        provider = o["provider"] as? String ?? ""
        project = o["project"] as? String ?? ""
        model = o["model"] as? String ?? ""
        startedAt = statInt(o, "startedAt")
        lastAt = statInt(o, "lastAt")
        tokens = UsageTokens(o["tokens"] as? [String: Any] ?? [:])
        models = (o["models"] as? [[String: Any]] ?? []).map(UsageDailyModel.init)
        machine = o["machine"] as? String
    }
}

/// A computer the Stats screen can show: the Mac itself ("local") or one it
/// pairs with, with its total for the period once read.
struct UsageMachine: Identifiable, Equatable {
    let id: String
    let name: String
    let platform: String
    let headless: Bool?
    let local: Bool
    let connected: Bool
    let totalTokens: Int?
    /// Why its stats couldn't be read, leaving it out of the "all" total.
    let error: String?

    var isLinuxHost: Bool { platform == "linux" && headless != false }
    var isCounted: Bool { connected && error == nil }

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        name = o["name"] as? String ?? ""
        platform = o["platform"] as? String ?? ""
        headless = o["headless"] as? Bool
        local = o["local"] as? Bool ?? false
        connected = o["connected"] as? Bool ?? false
        totalTokens = (o["totalTokens"] as? NSNumber)?.intValue
        error = o["error"] as? String
    }
}

/// How many history files each provider contributed (for the footer note).
struct UsageSource: Identifiable {
    let provider: String
    let files: Int

    var id: String { provider }

    init(_ o: [String: Any]) {
        provider = o["provider"] as? String ?? ""
        files = statInt(o, "files")
    }
}

/// The full stats snapshot for a period. `models` drives the cost estimate;
/// `providers`/`projects` the breakdowns; `daily` the chart.
struct AgentStats {
    let generatedAt: Int
    let days: Int
    let sessions: Int
    let totals: UsageTokens
    let providers: [UsageBreakdown]
    let projects: [UsageBreakdown]
    let models: [UsageBreakdown]
    let daily: [UsageDaily]
    /// Today by the hour, dated "2026-10-01T09" and without models; nil for a longer
    /// period, and from a computer too old to say.
    let hours: [UsageDaily]?
    /// The project each copy was made from, by name.
    let copies: [String: String]
    let recentSessions: [UsageSession]
    let sources: [UsageSource]
    /// Whose usage this is ("all", "local" or a slug); nil from a Mac that
    /// predates picking, which only ever answers for itself.
    let machine: String?
    /// The computers the screen can pick from, this Mac first.
    let machines: [UsageMachine]

    init(_ o: [String: Any], reply: [String: Any] = [:]) {
        generatedAt = statInt(o, "generatedAt")
        days = statInt(o, "days")
        sessions = statInt(o, "sessions")
        totals = UsageTokens(o["totals"] as? [String: Any] ?? [:])
        providers = (o["providers"] as? [[String: Any]] ?? []).map(UsageBreakdown.init)
        projects = (o["projects"] as? [[String: Any]] ?? []).map(UsageBreakdown.init)
        models = (o["models"] as? [[String: Any]] ?? []).map(UsageBreakdown.init)
        daily = (o["daily"] as? [[String: Any]] ?? []).map(UsageDaily.init)
        hours = (o["hours"] as? [[String: Any]])?.map(UsageDaily.init)
        copies = o["copies"] as? [String: String] ?? [:]
        recentSessions = (o["recentSessions"] as? [[String: Any]] ?? []).map(UsageSession.init)
        sources = (o["sources"] as? [[String: Any]] ?? []).map(UsageSource.init)
        machine = reply["machine"] as? String
        machines = (reply["machines"] as? [[String: Any]] ?? []).map(UsageMachine.init)
    }
}
