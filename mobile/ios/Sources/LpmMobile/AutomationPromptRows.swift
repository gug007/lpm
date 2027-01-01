import SwiftUI

/// An automation's prompt, with the user's skills listed under a "/" that starts it.
/// The Mac fills the skill in on each run.
struct AutomationPromptRows: View {
    @Environment(AppModel.self) private var model
    @Binding var prompt: String
    /// The project it runs in; nil for several or none, which get the global skills.
    let project: String?

    var body: some View {
        let skills = model.automationSkills(in: project)
        TextField("What should the agent do?", text: $prompt, axis: .vertical)
            .lineLimit(2...8)
            .onAppear { model.openAutomationSkills(project) }
            .onDisappear { model.closeAutomationSkills(project) }
            .onChange(of: project) { old, new in
                model.openAutomationSkills(new)
                model.closeAutomationSkills(old)
            }
        if let matches = SkillCall.matches(prompt, in: skills), !matches.isEmpty {
            SlashMenu(commands: matches, pick: { prompt = "/\($0.name) " }, onManage: nil)
                .listRowInsets(EdgeInsets())
        } else if let asks = SkillCall.asks(prompt, in: skills) {
            Text("It asks for \(asks).")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
    }
}

/// A prompt that is one of the user's skills, `/name args` as a whole.
enum SkillCall {
    /// The skills a name still being typed fits; nil once it's typed, or when the
    /// prompt doesn't start with "/".
    static func matches(_ prompt: String, in skills: [SlashCommand]) -> [SlashCommand]? {
        guard prompt.hasPrefix("/"), !prompt.contains(where: \.isWhitespace) else { return nil }
        return skills.matching(String(prompt.dropFirst()))
    }

    /// What the skill it names asks for, while nothing is given to it.
    static func asks(_ prompt: String, in skills: [SlashCommand]) -> String? {
        let text = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.hasPrefix("/"), !text.contains(where: \.isWhitespace) else { return nil }
        let name = String(text.dropFirst())
        let hint = skills.first { $0.name.caseInsensitiveCompare(name) == .orderedSame }?.argumentHint
        return hint?.isEmpty == false ? hint : nil
    }
}

extension AppModel {
    private var fillsAutomationSkills: Bool {
        lpmCommandsAvailable && client?.hostFeatures.contains(LpmClient.jobSkillsFeature) == true
    }

    func automationSkills(in project: String?) -> [SlashCommand] {
        fillsAutomationSkills ? lpmCommands.lists[project ?? ""]?.slashRows ?? [] : []
    }

    func openAutomationSkills(_ project: String?) {
        if fillsAutomationSkills { lpmCommands.open(project ?? "") }
    }

    func closeAutomationSkills(_ project: String?) {
        lpmCommands.close(project ?? "")
    }
}

extension LpmCommandLists {
    /// The skills as "/" rows, the project's own in place of a global one of its name.
    var slashRows: [SlashCommand] {
        var taken: Set<String> = []
        return ((project?.commands ?? []) + global.commands)
            .filter { taken.insert($0.name.lowercased()).inserted }
            .map(SlashCommand.init)
    }
}
