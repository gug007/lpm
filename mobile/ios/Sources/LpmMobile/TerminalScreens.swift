import Foundation

/// What a terminal screen hands the model so the stream, the composer and the
/// "@ terminal output" mention reach its web view.
struct TerminalHooks {
    let seed: (_ cols: Int, _ rows: Int, _ data: String, _ reset: Bool) -> Void
    let output: (String) -> Void
    let submit: (String) -> Void
    let capture: (_ lines: Int, _ done: @escaping (String) -> Void) -> Void
    /// Whether a message submitted here is still on its way into the terminal.
    var submitting: () -> Bool = { false }
    /// Types what waited while another copy typed.
    var resume: () -> Void = {}
    /// The size the terminal now has.
    var size: (_ cols: Int, _ rows: Int) -> Void = { _, _ in }
}

/// The screens showing each terminal, oldest first. Two can show the same
/// terminal for a moment — tapping its notification pushes a fresh copy while the
/// one opened from the project list is still closing — so the hooks follow the
/// newest copy, and only the last copy to close lets the stream go. One that was
/// left stays, out of sight, for as long as a message is on its way through it.
final class TerminalScreens {
    enum Closed {
        /// Another copy closed; the newest one in sight keeps the stream.
        case covered
        /// The newest copy closed and an older one is showing again.
        case revealed
        /// Nobody sees the terminal any more, but one that was left still reads it.
        case unseen
        /// No screen shows the terminal any more.
        case last
    }

    private struct Screen {
        let key: ObjectIdentifier
        let hooks: TerminalHooks
        var left = false
    }

    private var stacks: [String: [Screen]] = [:]
    /// The copy whose messages are being typed into each terminal.
    private var typing: [String: ObjectIdentifier] = [:]

    /// The newest copy in sight.
    func current(_ id: String) -> TerminalHooks? { stacks[id]?.last { !$0.left }?.hooks }

    /// The newest copy in sight, and any other that a message is still on its way through.
    func live(_ id: String) -> [TerminalHooks] {
        guard let stack = stacks[id] else { return [] }
        if stack.count == 1, !stack[0].left { return [stack[0].hooks] }
        let newest = stack.last { !$0.left }?.key
        return stack.filter { $0.key == newest || $0.hooks.submitting() }.map(\.hooks)
    }

    func open(_ id: String, key: AnyObject, hooks: TerminalHooks) {
        stacks[id, default: []].append(Screen(key: ObjectIdentifier(key), hooks: hooks))
    }

    /// Nobody sees the copy from here on, though it isn't closed yet.
    func leave(_ id: String, key: AnyObject) -> Closed {
        guard let index = stacks[id]?.firstIndex(where: { $0.key == ObjectIdentifier(key) }) else { return .covered }
        let wasNewest = isNewest(id, index)
        stacks[id]?[index].left = true
        return closed(id, wasNewest)
    }

    func close(_ id: String, key: AnyObject) -> Closed {
        guard let stack = stacks[id] else { return .last }
        guard let index = stack.firstIndex(where: { $0.key == ObjectIdentifier(key) }) else { return .covered }
        let wasNewest = isNewest(id, index)
        stacks[id] = stack.count == 1 ? nil : stack.filter { $0.key != ObjectIdentifier(key) }
        typed(id, key: key)
        return closed(id, wasNewest)
    }

    private func isNewest(_ id: String, _ index: Int) -> Bool {
        stacks[id]?.lastIndex { !$0.left } == index
    }

    private func closed(_ id: String, _ wasNewest: Bool) -> Closed {
        guard let stack = stacks[id] else { return .last }
        guard wasNewest else { return .covered }
        return stack.contains { !$0.left } ? .revealed : .unseen
    }

    /// Whether the copy may type its messages now: two typing at once would run into
    /// each other in the agent's box.
    func mayType(_ id: String, key: AnyObject) -> Bool {
        if let typing = typing[id] { return typing == ObjectIdentifier(key) }
        typing[id] = ObjectIdentifier(key)
        return true
    }

    /// The copy's messages are in: another that waited types its own.
    func typed(_ id: String, key: AnyObject) {
        guard typing[id] == ObjectIdentifier(key) else { return }
        typing[id] = nil
        stacks[id]?.forEach { $0.hooks.resume() }
    }
}
