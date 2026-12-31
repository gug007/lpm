import Foundation

/// Demo handlers for the project list, sidebar, status, lifecycle (start/stop/
/// services), duplicate, add/remove, actions, and file reads. Also owns the
/// cross-domain hooks `demoAddProject` and `demoSetAgentStatus`, called by other
/// domains.
extension DemoServer {
    func registerProjectsHandlers() {
        register("projects") { [weak self] _ in
            guard let self else { return }
            self.push(self.world.projectsPayload())
        }
        register("sidebar") { [weak self] _ in
            guard let self else { return }
            self.push(self.world.sidebarPayload())
        }
        register("status") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.push(self.world.statusPayload(project))
        }
        register("duplicateDefaults") { [weak self] _ in
            guard let self else { return }
            self.push([
                "t": "duplicateDefaults",
                "excludeUncommitted": self.world.duplicateExcludeUncommitted,
                "reinstallDeps": self.world.duplicateReinstallDeps,
                "pullLatest": self.world.duplicatePullLatest,
            ])
        }

        registerAgentArchiveHandlers()
        registerLifecycleHandlers()
        registerServiceHandlers()
        registerServiceRestarts()
        registerServiceLogHandlers()
        registerProjectMutationHandlers()
        registerCreationHandlers()
        registerSidebarHandlers()
        registerActionHandlers()
    }

    // MARK: lifecycle

    private func registerLifecycleHandlers() {
        register("start") { [weak self] o in
            guard let self, let name = o["name"] as? String,
                  self.world.projectIndex(name) != nil else { return }
            let profile = o["profile"] as? String ?? ""
            let refused = self.world.projectIndex(name).map { self.startTargets($0, profile: profile) }?
                .compactMap { si in
                    self.world.project(named: name).flatMap {
                        self.startRefusal(project: name, service: $0.services[si].name)
                    }
                }.first
            if let refused {
                self.pushAfter(0.8, ["t": "start", "name": name, "ok": false, "error": refused])
                return
            }
            self.pushAfter(0.8) { [weak self] in
                guard let self, let idx = self.world.projectIndex(name) else { return nil }
                self.world.projects[idx].running = true
                self.world.projects[idx].activeProfile =
                    self.world.projects[idx].profiles.contains(where: { $0.name == profile }) ? profile : ""
                if !profile.isEmpty { self.world.projects[idx].lastProfile = profile }
                if let first = self.startTargets(idx, profile: profile).first {
                    self.world.projects[idx].services[first].start()
                }
                return ["t": "projects-changed"]
            }
            self.pushAfter(1.6) { [weak self] in
                guard let self, let idx = self.world.projectIndex(name),
                      self.world.projects[idx].running else { return nil }
                for si in self.startTargets(idx, profile: profile)
                where !self.world.projects[idx].services[si].running || self.world.projects[idx].services[si].exited {
                    self.world.projects[idx].services[si].start()
                }
                self.push(["t": "status-changed", "project": name])
                return ["t": "projects-changed"]
            }
        }
        register("stop") { [weak self] o in
            guard let self, let name = o["name"] as? String,
                  self.world.projectIndex(name) != nil else { return }
            self.pushAfter(0.9) { [weak self] in
                guard let self, let idx = self.world.projectIndex(name) else { return nil }
                self.world.projects[idx].running = false
                self.world.projects[idx].activeProfile = ""
                for si in self.world.projects[idx].services.indices {
                    self.world.projects[idx].services[si].stop()
                }
                self.push(["t": "status-changed", "project": name])
                return ["t": "projects-changed"]
            }
        }
        register("toggleService") { [weak self] o in
            guard let self, let name = o["name"] as? String,
                  let service = o["service"] as? String else { return }
            self.pushAfter(0.9) { [weak self] in
                guard let self, let idx = self.world.projectIndex(name),
                      let si = self.world.projects[idx].services.firstIndex(where: { $0.name == service })
                else { return nil }
                // Restarts one that ended, as the phone's Restart asks.
                let svc = self.world.projects[idx].services[si]
                if !svc.running || svc.exited, let refused = self.startRefusal(project: name, service: service) {
                    return ["t": "toggleService", "name": name, "service": service, "ok": false, "error": refused]
                }
                if svc.running && !svc.exited {
                    self.world.projects[idx].services[si].stop()
                } else {
                    self.world.projects[idx].services[si].start()
                    self.crashSoon(project: name, service: service)
                }
                self.world.projects[idx].running =
                    self.world.projects[idx].services.contains(where: { $0.running })
                return ["t": "projects-changed"]
            }
        }
    }

    private func startTargets(_ idx: Int, profile: String) -> [Int] {
        let p = world.projects[idx]
        if !profile.isEmpty, let prof = p.profiles.first(where: { $0.name == profile }) {
            return p.services.indices.filter { prof.services.contains(p.services[$0].name) }
        }
        return Array(p.services.indices)
    }

    // MARK: services, logs & files

    private func registerServiceHandlers() {
        register("services") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            guard let p = self.world.project(named: project) else {
                self.push(["t": "services", "project": project, "ok": false,
                           "error": "That project isn't available."])
                return
            }
            var services: [[String: Any]] = []
            var pane = 0
            for s in p.services {
                let live = p.running && s.running
                var d: [String: Any] = ["name": s.name, "running": live && !s.exited,
                                        "cmd": s.cmd, "port": self.world.movedPort(s.port, in: p)]
                if live { d["paneIndex"] = pane; pane += 1 }
                if live && s.exited {
                    d["exited"] = true
                    d["exitCode"] = s.exitCode ?? NSNull()
                }
                services.append(d)
            }
            self.push(["t": "services", "project": project, "ok": true,
                       "running": p.running, "services": services])
        }
        register("readFile") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let path = o["path"] as? String else { return }
            self.push(["t": "file", "project": project, "path": path, "ok": true,
                       "content": self.demoFileContent(project: project, path: path), "truncated": false])
        }
        register("fileChunk") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let path = o["path"] as? String else { return }
            let git = o["git"] as? [String: Any]
            let version = git.flatMap { DemoPictures.version(path: path, git: $0) }
            if git != nil, version == nil {
                self.push(["t": "fileChunk", "reqId": o["reqId"] ?? "", "ok": false, "missing": true,
                           "error": "There's no such version of this picture."])
                return
            }
            let bytes = version ?? Self.answerVideoFile(path) ?? (path == Self.summaryCardPath ? demoSummaryCardPNG()
                : Data(self.demoFileContent(project: project, path: path).utf8))
            let offset = min((o["offset"] as? NSNumber)?.intValue ?? 0, bytes.count)
            let length = (o["length"] as? NSNumber)?.intValue ?? bytes.count
            // Every sample file is the project's; a path that names its own place isn't.
            let inProject = path.hasPrefix("/") || path.hasPrefix("~") ? ""
                : path.hasPrefix("./") ? String(path.dropFirst(2)) : path
            self.push(["t": "fileChunk", "reqId": o["reqId"] ?? "", "ok": true, "path": path,
                       "projectPath": inProject, "size": bytes.count, "mtime": version == nil ? 1 : bytes.count, "offset": offset,
                       "data": bytes.subdata(in: offset..<min(bytes.count, offset + length))
                           .base64EncodedString()])
        }
    }

    // MARK: rename / remove / duplicate

    private func registerProjectMutationHandlers() {
        register("renameProject") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            if let idx = self.world.projectIndex(project) {
                let label = (o["name"] as? String ?? "")
                self.world.projects[idx].label = label.isEmpty ? project : label
            }
            self.push(["t": "renameProject", "project": project, "ok": true])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("setProjectAbout") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            if let idx = self.world.projectIndex(project) {
                self.world.projects[idx].about = (o["about"] as? String ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
            }
            self.push(["t": "setProjectAbout", "project": project, "ok": true])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("linkIcon") { [weak self] o in
            self?.push(["t": "linkIcon", "url": o["url"] as? String ?? "", "icon": NSNull()])
        }
        register("setWorkStatus") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let idx = self.world.projectIndex(project)
            if let patch = o["status"] as? [String: Any] {
                guard let next = WorkStatus(patch) else {
                    self.push(["t": "setWorkStatus", "project": project, "ok": false,
                               "error": "Couldn't set the status."])
                    return
                }
                if let idx {
                    let current = self.world.projects[idx].workStatus.flatMap(WorkStatus.init)
                    let kept = current?.key == next.key ? (current?.since ?? 0) : 0
                    let now = Int(Date().timeIntervalSince1970 * 1000)
                    self.world.projects[idx].workStatus =
                        self.workStatusDict(next, since: kept == 0 ? now : kept)
                }
            } else if let idx {
                self.world.projects[idx].workStatus = nil
            }
            self.push(["t": "setWorkStatus", "project": project, "ok": true])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("remove") { [weak self] o in
            guard let self else { return }
            let names = o["names"] as? [String] ?? (o["name"] as? String).map { [$0] } ?? []
            guard !self.world.projects.contains(where: { names.contains($0.parentName) }) else {
                self.push(["t": "remove", "ok": false,
                           "error": "Remove this project's duplicates first."])
                return
            }
            names.forEach(self.demoForgetProject)
            self.push(["t": "remove", "ok": true])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("duplicate") { [weak self] o in
            guard let self, let name = o["name"] as? String else { return }
            guard let source = self.world.project(named: name) else {
                self.push(["t": "duplicate", "ok": false,
                           "error": "That project isn't available."])
                return
            }
            let count = min(50, max(1, o["count"] as? Int ?? 1))
            let labels = o["labels"] as? [String] ?? []
            let abouts = o["abouts"] as? [String] ?? []
            let groupName = (o["groupName"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            let excludeUncommitted = o["excludeUncommitted"] as? Bool ?? false
            let pullLatest = o["pullLatest"] as? Bool ?? true
            self.world.duplicateExcludeUncommitted = excludeUncommitted
            self.world.duplicateReinstallDeps = o["reinstallDeps"] as? Bool ?? false
            self.world.duplicatePullLatest = pullLatest

            var runCmd = ""
            switch o["runMode"] as? String ?? "none" {
            case "action":
                if let actionName = o["action"] as? String,
                   let action = self.findAction(actionName, in: source.actions) {
                    runCmd = action["cmd"] as? String ?? ""
                }
            case "command":
                runCmd = (o["command"] as? String ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
            default:
                break
            }

            // Names are planned up front (so blank labels uniquify against each
            // other), but each copy lands at its progress tick so the list streams.
            var reserved = Set<String>()
            var plans: [(name: String, label: String, about: String)] = []
            for i in 0..<count {
                let label = (labels.indices.contains(i) ? labels[i] : "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let about = (abouts.indices.contains(i) ? abouts[i] : "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let copyName = self.duplicateName(of: name, label: label, reserved: reserved)
                reserved.insert(copyName)
                plans.append((copyName, label, about))
            }
            for (i, plan) in plans.enumerated() {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.7 * Double(i + 1)) { [weak self] in
                    guard let self else { return }
                    self.createDuplicate(of: name, named: plan.name, label: plan.label, about: plan.about,
                                         excludeUncommitted: excludeUncommitted,
                                         pullLatest: pullLatest, groupName: groupName,
                                         runCmd: runCmd)
                    self.push(["t": "duplicateProgress", "done": i + 1, "total": count,
                               "name": plan.name])
                    self.push(["t": "projects-changed"])
                }
            }
            self.pushAfter(0.7 * Double(count) + 0.5) {
                ["t": "duplicate", "ok": true, "name": plans.first?.name ?? name,
                 "names": plans.map(\.name)]
            }
        }
    }

    /// The name a copy lands under: its label's when it has one, else its source's.
    func duplicateName(of source: String, label: String, reserved: Set<String> = []) -> String {
        uniqueProjectName(label.isEmpty ? source : label, reserved: reserved)
    }

    func createDuplicate(of source: String, named copyName: String, label: String, about: String = "",
                                 excludeUncommitted: Bool, pullLatest: Bool,
                                 groupName: String?, runCmd: String) {
        guard world.project(named: source) != nil else { return }
        demoAddProject(name: copyName, copyOf: source)
        if let idx = world.projectIndex(copyName) {
            if !label.isEmpty { world.projects[idx].label = label }
            world.projects[idx].about = about
        }
        if excludeUncommitted { world.git[copyName]?.files = [] }
        if pullLatest { world.git[copyName]?.behind = 0 }
        if let groupName { moveProjectToFolder(copyName, folder: groupName) }
        demoSetUp(copyName)
        guard !runCmd.isEmpty else { return }
        ensureShellTerminal(copyName)
        demoWriteToShell(project: copyName, text: runCmd + "\r\n")
        writeToShellAfter(1.2, project: copyName,
                          text: commandOutput(cmd: runCmd, project: copyName))
    }

    // MARK: add / import / clone / discovery

    private func registerCreationHandlers() {
        register("createProject") { [weak self] o in
            guard let self, let name = o["name"] as? String else { return }
            guard !name.isEmpty else {
                self.push(["t": "createProject", "ok": false, "name": name,
                           "error": "Give this project a name."])
                return
            }
            guard self.world.projectIndex(name) == nil else {
                self.push(["t": "createProject", "ok": false, "name": name,
                           "error": "A project named “\(name)” already exists."])
                return
            }
            self.demoAddProject(name: name, copyOf: nil, empty: true)
            self.push(["t": "createProject", "ok": true, "name": name, "services": []])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("createSshProject") { [weak self] o in
            guard let self, let name = o["name"] as? String else { return }
            let ssh = o["ssh"] as? [String: Any] ?? [:]
            let host = ssh["host"] as? String ?? ""
            let user = ssh["user"] as? String ?? ""
            guard !host.isEmpty, !user.isEmpty else {
                self.push(["t": "createSshProject", "ok": false, "name": name,
                           "error": "Enter the host and user to connect as."])
                return
            }
            guard self.world.projectIndex(name) == nil else {
                self.push(["t": "createSshProject", "ok": false, "name": name,
                           "error": "A project named “\(name)” already exists."])
                return
            }
            self.world.projects.append(DemoWorld.Project(
                name: name, label: name, running: false, isRemote: true, sshHost: host,
                services: [DemoWorld.Svc(name: "shell", cmd: "ssh \(user)@\(host)",
                                         port: 0, running: false)]))
            self.world.sidebarOrder.append(name)
            self.demoCreateTerminals(project: name, copyOf: nil)
            self.push(["t": "createSshProject", "ok": true, "name": name])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
        register("cloneProject") { [weak self] o in
            guard let self, let name = o["name"] as? String else { return }
            let url = (o["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !url.isEmpty else {
                self.push(["t": "cloneProject", "ok": false, "name": name,
                           "error": "Enter a repository address."])
                return
            }
            guard self.world.projectIndex(name) == nil else {
                self.push(["t": "cloneProject", "ok": false, "name": name,
                           "error": "A project named “\(name)” already exists."])
                return
            }
            self.pushAfter(2.2) { [weak self] in
                guard let self, self.world.projectIndex(name) == nil else { return nil }
                self.demoAddProject(name: name, copyOf: nil)
                self.demoCloneGitState(from: "blog", to: name)
                self.push(["t": "projects-changed"])
                return ["t": "cloneProject", "ok": true, "name": name]
            }
        }
        register("listDirs") { [weak self] o in
            guard let self else { return }
            let path = self.canonicalPath(o["path"] as? String ?? "")
            guard self.demoHasDir(path) else {
                self.push(["t": "listDirs", "ok": false,
                           "error": "cannot open \(path): No such file or directory (os error 2)"])
                return
            }
            var reply: [String: Any] = ["t": "listDirs", "ok": true, "path": path,
                                        "dirs": self.demoDirs(path)]
            if let parent = self.parentPath(path) { reply["parent"] = parent }
            self.push(reply)
        }
        register("makeDir") { [weak self] o in
            guard let self else { return }
            let parent = self.canonicalPath(o["path"] as? String ?? "")
            let name = (o["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let taken = self.demoDirs(parent).contains { $0.caseInsensitiveCompare(name) == .orderedSame }
            let refusal = name.contains("/") ? "A name can't contain / or \\"
                : taken ? "\(name) already exists" : nil
            if let refusal {
                self.push(["t": "makeDir", "ok": false, "error": refusal])
                return
            }
            self.madeDirs[parent, default: []].append(name)
            self.push(["t": "makeDir", "ok": true, "path": parent == "/" ? "/\(name)" : "\(parent)/\(name)",
                       "parent": parent, "dirs": [String]()])
        }
        register("listSshHosts") { [weak self] _ in
            self?.push(["t": "listSshHosts", "ok": true, "hosts": Self.sshHosts])
        }
        register("checkSshProject") { [weak self] o in self?.demoCheckSsh(o) }
    }

    private func canonicalPath(_ raw: String) -> String {
        var p = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if p.isEmpty || p == "~" { return "/Users/demo" }
        if p.hasPrefix("~/") { p = "/Users/demo/" + p.dropFirst(2) }
        while p.count > 1 && p.hasSuffix("/") { p.removeLast() }
        return p
    }

    private func parentPath(_ path: String) -> String? {
        guard path != "/" else { return nil }
        let up = path.split(separator: "/").dropLast()
        return up.isEmpty ? "/" : "/" + up.joined(separator: "/")
    }

    private func demoDirs(_ path: String) -> [String] {
        guard let made = madeDirs[path] else { return seedDirs(path) }
        return (seedDirs(path) + made).sorted { $0.lowercased() < $1.lowercased() }
    }

    private func demoHasDir(_ path: String) -> Bool {
        guard let parent = parentPath(path), let name = path.split(separator: "/").last else { return path == "/" }
        return demoDirs(parent).contains(String(name))
    }

    private func seedDirs(_ path: String) -> [String] {
        switch path {
        case "/": return ["Applications", "Library", "System", "Users"]
        case "/Users": return ["Shared", "demo"]
        case "/Users/demo": return ["Desktop", "Developer", "Documents", "Downloads", "Projects"]
        case "/Users/demo/Projects":
            return ["api-gateway", "blog", "design-system", "mobile-app", "storefront"]
        case "/Users/demo/Developer": return ["experiments", "playground"]
        default: return []
        }
    }

    // MARK: sidebar folder ops

    private func registerSidebarHandlers() {
        register("sidebarCreateFolder") { [weak self] o in
            guard let self, let name = o["name"] as? String, !name.isEmpty else { return }
            if !self.world.folders.contains(where: { $0.name.caseInsensitiveCompare(name) == .orderedSame }) {
                let id = self.slug(name)
                self.world.folders.append(DemoWorld.Folder(id: id, name: name,
                                                           collapsed: false, members: []))
                self.world.sidebarOrder.append("group:\(id)")
            }
            self.sidebarMutationReply("sidebarCreateFolder")
        }
        register("sidebarRenameFolder") { [weak self] o in
            guard let self, let name = o["name"] as? String,
                  let newName = o["newName"] as? String else { return }
            if let fi = self.folderIndex(id: o["id"] as? String, name: name) {
                self.world.folders[fi].name = newName
            }
            self.sidebarMutationReply("sidebarRenameFolder")
        }
        register("sidebarDeleteFolder") { [weak self] o in
            guard let self, let name = o["name"] as? String else { return }
            if let fi = self.folderIndex(id: o["id"] as? String, name: name) {
                let folder = self.world.folders[fi]
                if let ti = self.world.sidebarOrder.firstIndex(of: "group:\(folder.id)") {
                    self.world.sidebarOrder.replaceSubrange(ti...ti, with: folder.members)
                } else {
                    self.world.sidebarOrder.append(contentsOf: folder.members)
                }
                self.world.folders.remove(at: fi)
            }
            self.sidebarMutationReply("sidebarDeleteFolder")
        }
        register("sidebarMoveProject") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.moveProjectToFolder(project, folder: o["folder"] as? String, id: o["folderId"] as? String)
            self.sidebarMutationReply("sidebarMoveProject")
        }
        register("sidebarPin") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.world.pins.removeAll { $0 == project }
            if o["pinned"] as? Bool ?? true { self.world.pins.append(project) }
            self.sidebarMutationReply("sidebarPin")
        }
    }

    // MARK: actions (terminal relay + background runs)

    private func registerActionHandlers() {
        register("runAction") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let actionName = o["action"] as? String else { return }
            guard let p = self.world.project(named: project),
                  let action = self.findAction(actionName, in: p.actions) else {
                self.push(["t": "runAction", "ok": false, "project": project,
                           "error": "That action isn't available."])
                return
            }
            let values = o["inputValues"] as? [String: String] ?? [:]
            let cmd = self.substitute(action["cmd"] as? String ?? actionName, values)
            let label = (action["label"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? actionName
            let id = "demo-\(project)-run-\(Int(Date().timeIntervalSince1970 * 1000))"
            if var agent = self.demoActionAgentTerminal(action, prompt: o["prompt"] as? String ?? "",
                                                        label: label, id: id, project: project) {
                agent.action = actionName
                if o["agent"] as? String == "claude", let account = o["account"] as? String {
                    agent.claudeAccount = account
                }
                self.world.terminals[project, default: []].append(agent)
                self.push(["t": "runAction", "ok": true])
                return
            }
            self.world.terminals[project, default: []].append(
                DemoWorld.Terminal(id: id, label: label, project: project, action: actionName,
                                   buffer: self.shellPrompt(project) + cmd + "\r\n"))
            self.push(["t": "runAction", "ok": true])
            self.demoRunActionCommand(id, cmd, project: project)
        }
        register("runActionBackground") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let actionName = o["action"] as? String,
                  let runId = o["runId"] as? String else { return }
            guard let p = self.world.project(named: project),
                  let action = self.findAction(actionName, in: p.actions) else {
                self.push(["t": "runActionBackground", "ok": false, "runId": runId,
                           "error": "That action isn't available."])
                return
            }
            let values = o["inputValues"] as? [String: String] ?? [:]
            let cmd = self.substitute(action["cmd"] as? String ?? actionName, values)
            let label = (action["label"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? actionName
            let now = Date().timeIntervalSince1970
            let (duration, lines) = self.bgRunScript(cmd: cmd, project: project, values: values)
            self.world.backgroundRuns.append(DemoWorld.BgRun(
                runId: runId, project: project, label: label,
                startedAt: Int(now), startedRef: now, duration: duration, lines: lines, action: actionName))
            self.push(["t": "runActionBackground", "ok": true])
        }
        register("actionBgOutput") { [weak self] o in
            guard let self, let runId = o["runId"] as? String else { return }
            self.reapExpiredRuns()
            guard let run = self.world.backgroundRuns.first(where: { $0.runId == runId }) else {
                self.push(["t": "actionBgOutput", "ok": true, "found": false, "runId": runId])
                return
            }
            var reply = self.bgRunSnapshot(run)
            reply["t"] = "actionBgOutput"
            reply["ok"] = true
            reply["found"] = true
            self.push(reply)
        }
        register("cancelActionBackground") { [weak self] o in
            guard let self, let runId = o["runId"] as? String else { return }
            if let idx = self.world.backgroundRuns.firstIndex(where: { $0.runId == runId }),
               self.world.backgroundRuns[idx].cancelledAt == nil,
               Date().timeIntervalSince1970 - self.world.backgroundRuns[idx].startedRef
                   < self.world.backgroundRuns[idx].duration {
                self.world.backgroundRuns[idx].cancelledAt = Date().timeIntervalSince1970
            }
            self.demoForgetCommand(runId)
            self.push(["t": "cancelActionBackground", "ok": true, "runId": runId])
        }
        register("backgroundRuns") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.reapExpiredRuns()
            let runs = self.world.backgroundRuns
                .filter { $0.project == project }
                .sorted { $0.startedAt > $1.startedAt }
                .map { run -> [String: Any] in
                    var d = self.bgRunSnapshot(run)
                    d.removeValue(forKey: "project")
                    d.removeValue(forKey: "text")
                    d.removeValue(forKey: "tests")
                    return d
                }
            self.push(["t": "backgroundRuns", "ok": true, "project": project, "runs": runs])
        }
    }

    private func bgRunSnapshot(_ run: DemoWorld.BgRun) -> [String: Any] {
        let now = Date().timeIntervalSince1970
        let cutoff = min(now, run.cancelledAt ?? now) - run.startedRef
        let running = run.cancelledAt == nil && now - run.startedRef < run.duration
        let cancelled = run.cancelledAt != nil
        let text = run.lines.filter { $0.at <= cutoff }.map(\.text).joined(separator: "\n")
        let failed = !running && run.testsFailed
        var snapshot: [String: Any] = [
            "runId": run.runId, "project": run.project, "label": run.label,
            "startedAt": run.startedAt, "text": text.isEmpty ? text : text + "\n",
            "running": running, "success": !cancelled && !running && !failed,
            "error": cancelled ? "cancelled" : failed ? "exit status 1" : ""]
        if failed { snapshot["tests"] = Self.demoTestReport(run) }
        return snapshot
    }

    private func reapExpiredRuns() {
        let now = Date().timeIntervalSince1970
        world.backgroundRuns.removeAll { run in
            let end = run.cancelledAt ?? (run.startedRef + run.duration)
            let finished = run.cancelledAt != nil || now - run.startedRef >= run.duration
            return finished && now - end > 300
        }
    }

    private func bgRunScript(cmd: String, project: String,
                             values: [String: String]) -> (Double, [DemoWorld.BgRunLine]) {
        func line(_ at: Double, _ text: String) -> DemoWorld.BgRunLine {
            DemoWorld.BgRunLine(at: at, text: text)
        }
        let c = cmd.lowercased()
        if c.contains("go test") { return Self.demoTestRun(cmd: cmd, project: project) }
        if c.contains("release") {
            return (5.0, [
                line(0, "$ \(cmd)"),
                line(0.8, "Tagging v2.4.2…"),
                line(2.0, "Building linux/amd64, linux/arm64…"),
                line(3.4, "Pushing ghcr.io/acme/\(project):v2.4.2…"),
                line(4.6, "Released v2.4.2."),
            ])
        }
        if c.contains("clean") {
            return (5.5, [
                line(0, "$ \(cmd)"),
                line(0.9, "Removing node_modules/.cache…"),
                line(2.2, "Removing .expo…"),
                line(3.4, "Resetting the bundler cache…"),
                line(5.2, "Caches cleared."),
            ])
        }
        if c.contains("new-post") {
            let title = values["title"] ?? "untitled"
            return (4.5, [
                line(0, "$ \(cmd)"),
                line(1.0, "Creating a new draft…"),
                line(2.4, "posts/\(slug(title)).md created"),
                line(4.2, "Draft ready — happy writing!"),
            ])
        }
        return (5.0, [
            line(0, "$ \(cmd)"),
            line(1.2, "Running…"),
            line(4.6, "Done."),
        ])
    }

    func commandOutput(cmd: String, project: String) -> String {
        let c = cmd.lowercased()
        let lines: [String]
        if c.contains("go test") {
            lines = ["ok  \(project)/internal/auth  0.31s",
                     "ok  \(project)/internal/routes  0.58s",
                     "ok  \(project)/cmd/server  0.22s",
                     "PASS"]
        } else if c.contains("test") {
            lines = [" RUN  v3.1.4 /Users/demo/Projects/\(project)",
                     "",
                     " ✓ lib/payments.test.ts (6 tests) 41ms",
                     " ✓ components/CheckoutForm.test.tsx (9 tests) 187ms",
                     " ✓ app/checkout/page.test.tsx (4 tests) 96ms",
                     "",
                     " Test Files  3 passed (3)",
                     "      Tests  19 passed (19)",
                     "   Duration  1.24s"]
        } else if c.contains("lint") {
            lines = ["> \(project)@1.4.2 lint",
                     "> next lint",
                     "",
                     "✔ No ESLint warnings or errors"]
        } else if c.contains("build") {
            lines = ["▲ Next.js 15.3.2",
                     "Creating an optimized production build…",
                     "✓ Compiled successfully"]
        } else {
            lines = ["Done."]
        }
        return lines.joined(separator: "\r\n")
    }

    // MARK: cross-domain hooks

    private func demoForgetProject(_ name: String) {
        world.projects.removeAll { $0.name == name }
        world.terminals[name] = nil
        world.backgroundRuns.removeAll { $0.project == name }
        world.sidebarOrder.removeAll { $0 == name }
        world.ciCreated[name] = nil
        world.ciMerged.remove(name)
        world.copyMerged[name] = nil
        world.setupOutput[name] = nil
        for i in world.folders.indices {
            world.folders[i].members.removeAll { $0 == name }
        }
    }

    /// Add a project to the world — a fresh project (`copyOf` nil) or a duplicate
    /// of an existing one. Called by createProject/duplicate. An `empty` folder
    /// names nothing to run, so it gets the Mac's placeholder service.
    func demoAddProject(name: String, copyOf: String?, empty: Bool = false) {
        guard world.projectIndex(name) == nil else { return }
        if let copyOf, var p = world.project(named: copyOf) {
            // A copy of a copy is another copy of the original, as on the Mac.
            let original = world.originalName(of: copyOf)
            p.name = name
            p.label = name
            p.about = ""
            p.parentName = original
            p.copyPorts = nil
            p.copySetup = ""
            p.setup = nil
            p.copyCleanup = ""
            p.copySlot = world.freeCopySlot(of: original)
            p.running = false
            p.activeProfile = ""
            for i in p.services.indices { p.services[i].stop() }
            p.status = []
            p.seen = []
            p.workStatus = nil
            p.autoPull = nil
            p.claudeAccount = nil
            p.claudeAccounts = nil
            p.codexAccount = nil
            world.projects.append(p)
            demoCreateTerminals(project: name, copyOf: copyOf)
            demoCloneGitState(from: copyOf, to: name)
        } else {
            world.projects.append(DemoWorld.Project(
                name: name, label: name, running: false,
                services: [empty
                    ? DemoWorld.Svc(name: "dev", cmd: "echo 'configure me'", port: 0, running: false)
                    : DemoWorld.Svc(name: "dev", cmd: "npm run dev", port: 3000, running: false)]))
            world.sidebarOrder.append(name)
            demoCreateTerminals(project: name, copyOf: nil)
        }
    }

    /// Set a project's agent-status entries and push a `status-changed`. Called by
    /// the terminal engine at Claude-script milestones. With `keepingOthers`, the
    /// project's other agents keep theirs.
    func demoSetAgentStatus(project: String, entries: [[String: Any]], keepingOthers: Bool = false) {
        guard let idx = world.projectIndex(project) else { return }
        let nowMs = Int(Date().timeIntervalSince1970 * 1000)
        let panes = entries.map { $0["paneID"] as? String ?? "" }
        let others = keepingOthers ? world.projects[idx].status.filter { !panes.contains($0.paneID) } : []
        world.projects[idx].status = others + entries.map { e in
            DemoWorld.Status(key: e["key"] as? String ?? "",
                             value: e["value"] as? String ?? "",
                             priority: e["priority"] as? Int ?? 0,
                             timestamp: e["timestamp"] as? Int ?? nowMs,
                             paneID: e["paneID"] as? String ?? "")
        }
        // An agent's next report on a tab ends its seen agent there.
        let reporting = Set(world.projects[idx].status.map(\.paneID))
        world.projects[idx].seen.removeAll { reporting.contains($0.paneID) }
        push(["t": "status-changed", "project": project])
        demoCloseFinished(project)
        demoRestartFinished(project)
    }

    // MARK: helpers

    /// The wire shape the Mac would write back: the normalized status, plus the
    /// clock a new status starts and a re-applied one keeps.
    private func workStatusDict(_ status: WorkStatus, since: Int) -> [String: Any] {
        var d: [String: Any] = ["state": status.state.rawValue, "since": since]
        if let label = status.label { d["label"] = label }
        if let emoji = status.emoji { d["emoji"] = emoji }
        if let note = status.note { d["note"] = note }
        return d
    }

    private func sidebarMutationReply(_ t: String) {
        var o = world.sidebarPayload()
        o["t"] = t
        o["ok"] = true
        push(o)
    }

    private func folderIndex(id: String?, name: String) -> Int? {
        if let id { return world.folders.firstIndex { $0.id == id } }
        return world.folders.firstIndex { $0.name.caseInsensitiveCompare(name) == .orderedSame }
    }

    private func moveProjectToFolder(_ project: String, folder: String?, id: String? = nil) {
        for i in world.folders.indices { world.folders[i].members.removeAll { $0 == project } }
        world.sidebarOrder.removeAll { $0 == project }
        guard let folder, !folder.isEmpty else {
            world.sidebarOrder.append(project)
            return
        }
        let fi: Int
        if let existing = folderIndex(id: id, name: folder) {
            fi = existing
        } else {
            let id = slug(folder)
            world.folders.append(DemoWorld.Folder(id: id, name: folder,
                                                  collapsed: false, members: []))
            world.sidebarOrder.append("group:\(id)")
            fi = world.folders.count - 1
        }
        world.folders[fi].members.append(project)
    }

    private func ensureShellTerminal(_ project: String) {
        guard world.terminals[project]?.contains(where: { $0.cli.isEmpty }) != true else { return }
        let n = (world.terminals[project]?.count ?? 0) + 1
        let id = "demo-\(project)-shell-\(Int(Date().timeIntervalSince1970 * 1000))"
        world.terminals[project, default: []].append(
            DemoWorld.Terminal(id: id, label: "Terminal \(n)", project: project,
                               buffer: shellPrompt(project)))
    }

    private func writeToShellAfter(_ seconds: Double, project: String, text: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in
            self?.demoWriteToShell(project: project, text: text)
        }
    }

    func findAction(_ name: String, in actions: [[String: Any]]) -> [String: Any]? {
        for a in actions {
            if a["name"] as? String == name { return a }
            if let children = a["children"] as? [[String: Any]],
               let hit = findAction(name, in: children) {
                return hit
            }
        }
        return nil
    }

    private func substitute(_ cmd: String, _ values: [String: String]) -> String {
        var out = cmd
        for (k, v) in values { out = out.replacingOccurrences(of: "{{\(k)}}", with: v) }
        return out
    }

    func uniqueProjectName(_ base: String, reserved: Set<String> = []) -> String {
        let root = slug(base)
        var name = root
        var n = 2
        while world.projectIndex(name) != nil || reserved.contains(name) {
            name = "\(root)-\(n)"
            n += 1
        }
        return name
    }

    private func slug(_ s: String) -> String {
        let lowered = s.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let mapped = lowered.map { $0.isLetter || $0.isNumber ? $0 : "-" }
        var out = String(mapped)
        while out.contains("--") { out = out.replacingOccurrences(of: "--", with: "-") }
        return out.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }

    // MARK: fixture file contents

    func demoFileContent(project: String, path: String) -> String {
        if let edited = world.fileEdits[project + "\n" + path] { return edited }
        switch path {
        case "package.json" where project.hasPrefix("storefront"):
            return Self.storefrontPackageJson
        case "components/CheckoutForm.tsx": return Self.checkoutFormTsx
        case "app/checkout/page.tsx": return Self.checkoutPageTsx
        case "lib/payments.ts": return Self.paymentsTs
        case Self.demoTestFile: return Self.demoSearchTestGo
        case "README.md" where project.hasPrefix("storefront"):
            return Self.storefrontReadme
        default: return fallbackFile(project: project, path: path)
        }
    }

    private func fallbackFile(project: String, path: String) -> String {
        let name = path.split(separator: "/").last.map(String.init) ?? path
        if path.hasSuffix(".md") {
            return "# \(name)\n\nNotes for the \(project) project.\n"
        }
        if path.hasSuffix(".json") {
            return "{\n  \"name\": \"\(project)\",\n  \"version\": \"0.1.0\",\n  \"private\": true\n}\n"
        }
        if path.hasSuffix(".go") {
            return "package main\n\nimport \"log\"\n\nfunc main() {\n\tlog.Println(\"\(project) starting\")\n}\n"
        }
        return "// \(name)\n// Part of the \(project) project.\nexport {}\n"
    }

    private static let storefrontPackageJson = """
    {
      "name": "storefront",
      "version": "1.4.2",
      "private": true,
      "scripts": {
        "dev": "next dev",
        "api": "npm run api",
        "worker": "npm run worker",
        "build": "next build",
        "test": "vitest run",
        "lint": "next lint"
      },
      "dependencies": {
        "next": "15.3.2",
        "react": "19.1.0",
        "react-dom": "19.1.0",
        "zod": "3.24.1"
      },
      "devDependencies": {
        "typescript": "5.8.2",
        "vitest": "3.1.4"
      }
    }
    """

    private static let checkoutFormTsx = """
    "use client"
    import { useState } from "react"
    import { Button } from "@/components/ui/button"
    import { Input } from "@/components/ui/input"
    import { formatPrice } from "@/lib/format"
    import { createPaymentIntent, type PaymentMethod } from "@/lib/payments"
    import { PaymentMethodPicker } from "./PaymentMethodPicker"

    type CheckoutFormProps = {
      cart: Cart
      onComplete: () => void
    }

    export function CheckoutForm({ cart, onComplete }: CheckoutFormProps) {
      const [email, setEmail] = useState("")
      const [method, setMethod] = useState<PaymentMethod>("card")
      const [submitting, setSubmitting] = useState(false)
      const [error, setError] = useState<string | null>(null)

      async function handleSubmit(event: React.FormEvent) {
        event.preventDefault()
        setSubmitting(true)
        setError(null)
        try {
          const intent = await createPaymentIntent(cart, method)
          await submitOrder({ email, intent, items: cart.items })
          onComplete()
        } catch {
          setError("Payment failed. Please try again.")
        } finally {
          setSubmitting(false)
        }
      }

      return (
        <form onSubmit={handleSubmit} className="grid gap-4">
          <Input
            type="email"
            name="email"
            label="Email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <PaymentMethodPicker value={method} onChange={setMethod} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Placing order…" : `Pay ${formatPrice(cart.total)}`}
          </Button>
        </form>
      )
    }
    """

    private static let checkoutPageTsx = """
    import { CheckoutForm } from "@/components/CheckoutForm"
    import { OrderSummary } from "@/components/OrderSummary"
    import { getCart } from "@/lib/cart"

    export const metadata = { title: "Checkout" }

    export default async function CheckoutPage() {
      const cart = await getCart()

      return (
        <main className="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:grid-cols-[1fr_360px]">
          <section>
            <h1 className="text-2xl font-semibold">Checkout</h1>
            <CheckoutForm cart={cart} />
          </section>
          <OrderSummary cart={cart} />
        </main>
      )
    }
    """

    private static let paymentsTs = """
    import type { Cart } from "./cart"

    export type PaymentMethod = "card" | "apple-pay"

    export type PaymentIntent = {
      id: string
      amount: number
      method: PaymentMethod
    }

    export async function createPaymentIntent(
      cart: Cart,
      method: PaymentMethod,
    ): Promise<PaymentIntent> {
      const res = await fetch("/api/payments/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: cart.total, method }),
      })
      if (!res.ok) throw new Error("Could not start the payment")
      return res.json()
    }
    """

    private static let storefrontReadme = """
    # storefront

    A demo Next.js shop: product pages, a cart, and a checkout flow.

    ## Getting started

    ```sh
    npm install
    npm run dev
    ```

    ## Payments

    Checkout talks to the new payments module in `lib/payments.ts`. Set
    `PAYMENT_API_KEY` in `.env.local` before testing the flow locally.

    ## Deployment

    Merging to `main` deploys to production. `npm test` and `npm run lint` run first.
    """
}
