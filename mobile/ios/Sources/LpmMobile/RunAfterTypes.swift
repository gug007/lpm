import Foundation

/// Something an action can wait for, as the Mac says it stands right now: CI
/// passing on the checked-out branch, an agent at work finishing, or another
/// action running in the background ending.
struct RunAfterOption: Identifiable, Equatable {
    /// "ciPassed", "agentFinished" or "actionFinished".
    let on: String
    /// The branch, the agent's terminal, or the background run.
    let target: String
    /// "CI passes on main".
    var label: String
    /// "after CI": what the button wears while it waits.
    var chip: String
    /// "4 running".
    let now: String
    /// Nothing left to wait for, like CI that already passed.
    var disabled = false
    /// On an `actionFinished` option, the action that's running.
    var action = ""

    var id: String { "\(on):\(target)" }

    init(on: String, target: String, label: String, chip: String, now: String, disabled: Bool = false,
         action: String = "") {
        self.on = on
        self.target = target
        self.label = label
        self.chip = chip
        self.now = now
        self.disabled = disabled
        self.action = action
    }

    init?(_ o: [String: Any]) {
        guard let on = o["on"] as? String, let target = o["target"] as? String, !target.isEmpty else { return nil }
        self.init(on: on, target: target, label: o["label"] as? String ?? "", chip: o["chip"] as? String ?? "",
                  now: o["now"] as? String ?? "", disabled: o["disabled"] as? Bool ?? false,
                  action: o["action"] as? String ?? "")
    }

    /// Worded with the name the button shows for the action it waits on.
    func named(_ name: String) -> RunAfterOption {
        var copy = self
        copy.label = "\(name) finishes"
        copy.chip = "after \(name)"
        return copy
    }
}

/// An action waiting to run once its option happens; the Mac holds the list.
struct RunAfterWait: Equatable {
    let project: String
    let action: String
    let actionLabel: String
    let on: String
    let target: String
    let label: String
    let chip: String
    let now: String
    let inputValues: [String: String]
    let armedAt: Int

    var key: String { Self.key(project, action) }

    static func key(_ project: String, _ action: String) -> String { "\(project)\u{0}\(action)" }

    init(project: String, action: Action, option: RunAfterOption, inputValues: [String: String]) {
        self.project = project
        self.action = action.name
        actionLabel = action.shortName
        on = option.on
        target = option.target
        label = option.label
        chip = option.chip
        now = option.now
        self.inputValues = inputValues
        armedAt = 0
    }

    init?(_ o: [String: Any]) {
        guard let project = o["project"] as? String, let action = o["action"] as? String,
              let on = o["on"] as? String, let target = o["target"] as? String else { return nil }
        self.project = project
        self.action = action
        actionLabel = o["actionLabel"] as? String ?? ""
        self.on = on
        self.target = target
        label = o["label"] as? String ?? ""
        chip = o["chip"] as? String ?? ""
        now = o["now"] as? String ?? ""
        inputValues = o["inputValues"] as? [String: String] ?? [:]
        armedAt = (o["armedAt"] as? NSNumber)?.intValue ?? 0
    }

    func waitsOn(_ option: RunAfterOption) -> Bool { option.on == on && option.target == target }

    var wire: [String: Any] {
        ["project": project, "action": action, "actionLabel": actionLabel, "on": on, "target": target,
         "label": label, "chip": chip, "now": now, "inputValues": inputValues]
    }
}

extension Action {
    /// A button whose tap runs a command can wait to run: not a group of them,
    /// a popup or a mini app.
    var canRunAfter: Bool { !cmd.isEmpty && children.isEmpty && type != "app" && app == nil }

    /// "🚀 Release": the button's name without the live readings its label adds
    /// ("· v2.4.1 · 3d ago").
    var shortName: String {
        let first = (label.isEmpty ? name : label).components(separatedBy: " · ")[0]
            .trimmingCharacters(in: .whitespaces)
        let base = first.isEmpty ? name : first
        return emoji.isEmpty ? base : "\(emoji) \(base)"
    }

    /// "Patch, Stable": the answers a wait was given, as its questions offered
    /// them; a password is left out.
    func choicesText(_ values: [String: String]) -> String {
        inputs.compactMap { input -> String? in
            guard let value = values[input.key], !value.isEmpty, !input.isSecret else { return nil }
            guard let picked = input.options.first(where: { $0.value == value }) else { return value }
            return picked.label.components(separatedBy: " — ")[0].trimmingCharacters(in: .whitespaces)
        }
        .joined(separator: ", ")
    }
}
