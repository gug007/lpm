import SwiftUI
import UIKit
import WebKit

/// Pre-warms WebKit for the terminal web views. Creating the first WKWebView
/// cold-starts WebKit's helper processes (GPU/WebContent/Networking) — the device
/// logs show that taking ~2s. iOS 15+ shares one WebContent process across all
/// WKWebViews automatically, so spinning up one throwaway view at launch (which
/// also parses xterm.js) means the first terminal the user opens reuses the warm
/// process instead of paying that cost.
enum TerminalWebPool {
    private static var warmup: WKWebView?

    /// The bundled xterm page + assets (preserved "web/" folder).
    static var webDir: URL {
        (Bundle.main.resourceURL ?? Bundle.main.bundleURL)
            .appendingPathComponent("web", isDirectory: true)
    }

    /// Create one throwaway web view at launch so WebKit's processes are live and
    /// xterm.js is parsed before the first real terminal opens. Idempotent.
    static func prewarm() {
        guard warmup == nil else { return }
        let web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        web.loadFileURL(webDir.appendingPathComponent("terminal.html"),
                        allowingReadAccessTo: webDir)
        warmup = web
    }
}

/// The terminal, rendered by xterm.js inside a WKWebView — the same emulator the
/// desktop uses, so rendering matches and (unlike SwiftTerm's iOS view) scrollback
/// works: xterm owns a real scrolling viewport with 10k lines of history.
///
/// Wiring mirrors the old SwiftTerm representable: server output is fed in, xterm
/// posts keystrokes and its fitted geometry back out. Output crosses the JS bridge
/// as base64(UTF-8) to avoid string-escaping hazards in evaluateJavaScript.
struct WebTerminalView: UIViewRepresentable {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    /// Fired once, when the first screen content renders — lets the host screen
    /// drop its loading spinner.
    var onFirstContent: (() -> Void)? = nil
    /// Heights at the top and bottom of the web view that sit out of sight, so
    /// xterm fits its rows to the part between them.
    var hiddenInsets = EdgeInsets()
    /// Kept current with where the text ends, for the keyboard slide.
    var textExtent: TextExtent? = nil
    /// Phone-local terminal preferences (Settings → Terminal). SwiftUI re-runs
    /// updateUIView when these change, which pushes them into the page.
    var fontSize: Int = TerminalPrefs.defaultFontSize
    var theme: TerminalTheme = TerminalPrefs.defaultTheme
    /// A file path was tapped: its readings (most likely first) and `:line`.
    var onOpenPath: ((_ paths: [String], _ line: Int) -> Void)? = nil
    /// Find in this terminal, when the screen offers it.
    var find: TerminalFind? = nil
    /// The last command's output to copy, for the screen's menu.
    var lastOutput: TerminalLastOutput? = nil
    /// Text picked with a hold, for the composer.
    var onAddToPrompt: ((String) -> Void)? = nil
    /// The screen kept from before, while the Mac is away: shown until a live one is.
    var savedScreen: String? = nil
    /// The kept screen is up.
    var onSavedShown: (() -> Void)? = nil
    /// The screen shows the terminal as a chat over this view.
    var chat = false

    func makeCoordinator() -> Coordinator { Coordinator(model: model, termId: term.id, project: term.project) }

    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.add(context.coordinator, name: "input")
        controller.add(context.coordinator, name: "enter")
        controller.add(context.coordinator, name: "resize")
        controller.add(context.coordinator, name: "ready")
        controller.add(context.coordinator, name: "submitted")
        controller.add(context.coordinator, name: "openPath")
        controller.add(context.coordinator, name: "openURL")
        controller.add(context.coordinator, name: "extent")
        controller.add(context.coordinator, name: "find")
        controller.add(context.coordinator, name: "selection")
        controller.add(context.coordinator, name: "lastCommand")

        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.allowsInlineMediaPlayback = true

        // Ground matches the selected terminal theme's background, so there's no
        // color mismatch behind the page while it loads and the safe-area padding
        // reads as one continuous surface with the terminal.
        let ground = theme.uiBackground
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = ground
        web.scrollView.backgroundColor = ground
        // WebKit leaves the keyboard's appearance to the view's own style, so in
        // light mode tapping the terminal would raise a light keyboard under the
        // dark composer. Every terminal theme is dark.
        web.overrideUserInterfaceStyle = .dark
        web.scrollView.contentInsetAdjustmentBehavior = .never
        // xterm owns scrolling inside the page; the webview itself must not bounce.
        web.scrollView.isScrollEnabled = false
        web.hideInputAccessoryBar()
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web
        context.coordinator.find = find
        find?.web = web
        context.coordinator.lastOutput = lastOutput
        lastOutput?.web = web
        // The page tells only what changes, and a new one has run nothing yet.
        lastOutput?.command = ""

        // Assets ship as a preserved "web/" folder; grant read access to the whole
        // folder so xterm's relative script/css loads resolve.
        let dir = TerminalWebPool.webDir
        web.loadFileURL(dir.appendingPathComponent("terminal.html"), allowingReadAccessTo: dir)

        context.coordinator.hiddenInsets = hiddenInsets
        context.coordinator.textExtent = textExtent
        context.coordinator.fontSize = fontSize
        context.coordinator.theme = theme
        context.coordinator.onFirstContent = onFirstContent
        context.coordinator.onOpenPath = onOpenPath
        context.coordinator.onAddToPrompt = onAddToPrompt
        context.coordinator.keeper.web = web
        context.coordinator.keeper.onShown = onSavedShown
        // Capture only the coordinator, not `context` — these closures outlive this
        // call (held by the model until the screen closes), and closing over the
        // context would keep the whole SwiftUI environment alive with them.
        let coordinator = context.coordinator
        model.openTerminalScreen(term.id, key: coordinator, hooks: TerminalHooks(
            seed: { [coordinator] cols, rows, data, reset in
                coordinator.seed(data, reset: reset, ptyCols: cols, ptyRows: rows)
            },
            output: { [coordinator] data in coordinator.feed(data) },
            submit: { [coordinator] text in coordinator.submit(text) },
            capture: { [coordinator] lines, done in coordinator.capture(lines, done) },
            submitting: { [coordinator] in coordinator.submitting },
            resume: { [coordinator] in coordinator.sendUnsent() },
            size: { [coordinator] cols, rows in coordinator.sized(cols: cols, rows: rows) }
        ), chat: chat)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        context.coordinator.onOpenPath = onOpenPath
        context.coordinator.onAddToPrompt = onAddToPrompt
        context.coordinator.applyFontSize(fontSize)
        context.coordinator.applyTheme(theme)
        context.coordinator.applyHiddenInsets(hiddenInsets)
        // Drawn for another screen's width, it isn't worth keeping. A chat sets no width.
        context.coordinator.keeper.keeps = model.isControlled(term.id) && !chat && model.keepsScreen(of: term)
        context.coordinator.keeper.show(savedScreen)
        // Re-assert the PTY size when this view starts driving it: taking control
        // triggers no new xterm sizeChanged on its own, so without this the PTY
        // would stay at the previous owner's geometry.
        context.coordinator.viewChanged(chat: chat, controlled: model.isControlled(term.id))
    }

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        coordinator.keeper.save()
        TerminalSendOff.close(web, coordinator) {
            web.configuration.userContentController.removeAllScriptMessageHandlers()
            coordinator.model?.closeTerminalScreen(coordinator.termId, key: coordinator)
        }
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var model: AppModel?
        let termId: String
        let project: String
        weak var web: WKWebView?
        weak var find: TerminalFind?
        weak var lastOutput: TerminalLastOutput?
        var hiddenInsets = EdgeInsets()
        var textExtent: TextExtent?
        var fontSize = TerminalPrefs.defaultFontSize
        var theme: TerminalTheme = TerminalPrefs.defaultTheme
        var onFirstContent: (() -> Void)?
        var onOpenPath: ((_ paths: [String], _ line: Int) -> Void)?
        var onAddToPrompt: ((String) -> Void)?
        let keeper: TerminalScreenKeeper
        private var ready = false
        private var announcedContent = false
        // Whether the page shows the live terminal, and what was sent before it
        // did: the page had no lpmSubmit yet, and the paste needs the program's
        // bracketed-paste mode, which the seed turns on.
        private var drawn = false
        private var unsent: [String] = []
        /// The messages the page, or this view before it, still has to deliver.
        private var delivering: [String] = [] {
            didSet { if delivering.isEmpty { delivered() } }
        }
        var submitting: Bool { !delivering.isEmpty }
        private var onDelivered: (() -> Void)?
        // Live output is coalesced: instead of one evaluateJavaScript per server
        // message (each a cross-process hop to WebContent), we accumulate bytes and
        // flush a single write per runloop tick. Big win under bursty output.
        private var feedBuffer = Data()
        private var flushScheduled = false
        // A seed that arrives before the page is ready; only the latest matters
        // since it's a full snapshot of the screen.
        private var pendingSeed: (data: String, cols: Int)?
        // Last size xterm fitted to, and whether this view drives the PTY's size —
        // so ownership handoff or leaving the chat can re-drive it to the phone's.
        private var lastCols = 0
        private var lastRows = 0
        private var drove = false
        /// Nobody sees the page any more: it's only up until its messages are in.
        private var left = false
        // The size the PTY has, and the one the page was told to keep to.
        private var ptySize = (cols: 0, rows: 0)
        private var followed = (cols: 0, rows: 0)
        // The insets last pushed to the page, so unchanged insets (the common
        // updateUIView case) skip a redundant cross-process evaluateJavaScript.
        private var lastAppliedInsets: (top: Int, bottom: Int)?
        // Last font size / theme pushed to the page, so unchanged values (the
        // common updateUIView case) skip a redundant cross-process evaluateJavaScript.
        private var lastAppliedFontSize = Int.min
        private var lastAppliedThemeKey: String?
        // App-lifecycle observers, and whether the app has actually been
        // backgrounded since the last revive (so brief interruptions that never
        // cost the web view its GPU resources don't trigger one).
        private var lifecycleObservers: [NSObjectProtocol] = []
        private var backgrounded = false

        init(model: AppModel, termId: String, project: String = "") {
            self.model = model
            self.termId = termId
            self.project = project
            keeper = TerminalScreenKeeper(model: model, terminal: termId)
            super.init()
            observeLifecycle()
        }

        deinit { lifecycleObservers.forEach(NotificationCenter.default.removeObserver) }

        private func observeLifecycle() {
            let center = NotificationCenter.default
            lifecycleObservers = [
                center.addObserver(forName: UIApplication.didEnterBackgroundNotification,
                                   object: nil, queue: .main) { [weak self] _ in
                    self?.backgrounded = true
                    MainActor.assumeIsolated { self?.keeper.save() }
                },
                center.addObserver(forName: UIApplication.didBecomeActiveNotification,
                                   object: nil, queue: .main) { [weak self] _ in
                    guard let self, self.backgrounded else { return }
                    self.backgrounded = false
                    self.revive()
                },
            ]
        }

        /// Bring the screen back after the app returns from the background.
        ///
        /// Two things go stale while the phone is locked. WebKit reclaims the web
        /// view's GPU resources — including xterm's WebGL glyph atlas — and the
        /// renderer keeps drawing from that dead atlas afterwards: cell backgrounds
        /// still paint but the glyphs come out blank, so the screen reads as empty
        /// rows with grey blocks. And the output that arrived while the phone was
        /// away is missing — iOS suspends the app seconds into the background, so
        /// the socket dies and whatever the terminal printed meanwhile never lands.
        /// Rebuild the renderer and ask the Mac for the missed slice, which the
        /// emulator applies exactly as if it had never been away.
        private func revive() {
            model?.resync(termId)
            guard ready else { return }
            web?.evaluateJavaScript("window.lpmRevive()")
        }

        /// This view drives the PTY's size while the phone owns the terminal and draws
        /// it here rather than as a chat (model.resize drops sizes otherwise). On
        /// starting to, on gaining ownership or back from the chat, resend the size it
        /// last fitted, once.
        func viewChanged(chat: Bool, controlled: Bool) {
            model?.showChat(termId, chat)
            let drives = controlled && !chat
            // The page stays live under what covers it now: a keyboard left open would
            // type into it unseen. Not during the view update that got us here.
            if drove, !drives { DispatchQueue.main.async { [weak web] in web?.endEditing(true) } }
            let gained = drives && !drove
            drove = drives
            follow()
            guard gained, lastCols > 0, lastRows > 0 else { return }
            ptySize = (lastCols, lastRows)
            model?.resize(termId, cols: lastCols, rows: lastRows)
        }

        /// From here on the terminal's size is up to whoever still shows it.
        func leave() {
            left = true
            drove = false
            follow()
            model?.leaveTerminalScreen(termId, key: self)
        }

        func sized(cols: Int, rows: Int) {
            ptySize = (cols, rows)
            follow()
        }

        /// Has the page keep the PTY's size while this view doesn't drive it.
        private func follow() {
            let size = drove ? (cols: 0, rows: 0) : ptySize
            guard ready, size != followed else { return }
            followed = size
            web?.evaluateJavaScript("window.lpmFollow(\(size.cols), \(size.rows))")
        }

        /// Submit a composed message via the page's bracketed-paste-aware helper.
        func submit(_ text: String) {
            unsent.append(text)
            delivering.append(text)
            sendUnsent()
        }

        /// Runs `done` once every message sent here is in, or after `limit` seconds.
        func whenDelivered(within limit: TimeInterval, _ done: @escaping () -> Void) {
            onDelivered = done
            DispatchQueue.main.asyncAfter(deadline: .now() + limit) { [weak self] in self?.delivered() }
        }

        private func delivered() {
            let done = onDelivered
            onDelivered = nil
            done?()
            model?.terminalScreens.typed(termId, key: self)
        }

        fileprivate func sendUnsent() {
            guard !unsent.isEmpty, ready, drawn,
                  model?.terminalScreens.mayType(termId, key: self) != false else { return }
            let cli = model?.agentCli(termId) ?? ""
            let agent = (try? JSONEncoder().encode(cli)).map { String(decoding: $0, as: UTF8.self) } ?? "''"
            // A chat hides the terminal, so the message is held from a panel open in there,
            // and from the shell once the agent quit.
            let covered = model?.showsChat(termId) == true
            let ended = model?.agentEnded(termId) == true
            for text in unsent {
                let b64 = Data(text.utf8).base64EncodedString()
                web?.evaluateJavaScript("window.lpmSubmit('\(b64)', \(agent), \(covered), \(ended))")
            }
            unsent.removeAll()
        }

        /// Capture the last `lines` of this phone's xterm buffer as text, for the
        /// composer's "@ terminal output" mention. Returns "" if the page isn't up.
        func capture(_ lines: Int, _ done: @escaping (String) -> Void) {
            guard let web else { done(""); return }
            web.evaluateJavaScript("window.lpmCapture(\(lines))") { result, _ in
                done(result as? String ?? "")
            }
        }

        /// Apply a seed. A resetting seed replays the whole screen, so any output
        /// buffered before it is stale — drop it. A non-resetting one is the slice
        /// this phone missed while it was away: it belongs after whatever is
        /// already buffered, so it goes through the normal feed path.
        func seed(_ data: String, reset: Bool, ptyCols: Int, ptyRows: Int) {
            matchPtySize(cols: ptyCols, rows: ptyRows)
            sized(cols: ptyCols, rows: ptyRows)
            guard reset else { feed(data); return }
            feedBuffer.removeAll(keepingCapacity: true)
            guard ready else { pendingSeed = (data, ptyCols); return }
            evalSeed(data, cols: ptyCols)
        }

        /// A seed carries the PTY's size, which can still be another surface's: a
        /// resize sent while the link was down is dropped, and the desktop resizes
        /// the PTY while the phone is away. xterm only reports a size when its own
        /// fit changes, so re-send ours.
        private func matchPtySize(cols: Int, rows: Int) {
            guard !left, lastCols > 0, lastRows > 0, cols != lastCols || rows != lastRows else { return }
            model?.resize(termId, cols: lastCols, rows: lastRows)
        }

        func feed(_ data: String) {
            feedBuffer.append(contentsOf: data.utf8)
            guard ready, !flushScheduled else { return }
            flushScheduled = true
            DispatchQueue.main.async { [weak self] in self?.flush() }
        }

        private func flush() {
            flushScheduled = false
            guard ready, !feedBuffer.isEmpty else { return }
            let b64 = feedBuffer.base64EncodedString()
            feedBuffer.removeAll(keepingCapacity: true)
            web?.evaluateJavaScript("window.lpmFeed('\(b64)')")
            keeper.noteLive()
            drawn = true
            announceContent()
            sendUnsent()
        }

        private func evalSeed(_ data: String, cols: Int) {
            let b64 = Data(data.utf8).base64EncodedString()
            web?.evaluateJavaScript("window.lpmSeed('\(b64)', \(cols))")
            keeper.noteLive()
            drawn = true
            announceContent()
            sendUnsent()
        }

        private func announceContent() {
            guard !announcedContent else { return }
            announcedContent = true
            onFirstContent?()
            flushPendingPrompt()
        }

        /// If "Ask agent…" queued a prompt for this terminal, submit it once the
        /// screen has seeded — a short delay lets xterm apply the seed (which turns
        /// on the running program's bracketed-paste mode) before the paste lands.
        private func flushPendingPrompt() {
            guard let model, let prompt = model.pendingAgentPrompt.removeValue(forKey: termId) else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak model, termId, project] in
                model?.sendWritten(prompt, to: termId, project: project)
            }
        }

        /// iOS killed the WebContent process (usually memory pressure while
        /// backgrounded). The view keeps showing its last rendered frame but all
        /// JS — touch handlers, keystroke wiring, rendering — is gone, so without
        /// this the terminal stays frozen until the screen is closed and reopened.
        /// Reload the page and re-drive the ready → seed flow to self-heal.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            ready = false
            drawn = false
            keeper.pageLost()
            lastOutput?.command = ""
            feedBuffer.removeAll(keepingCapacity: true)
            pendingSeed = nil
            lastAppliedInsets = nil
            lastAppliedFontSize = Int.min
            lastAppliedThemeKey = nil
            let dir = TerminalWebPool.webDir
            webView.loadFileURL(dir.appendingPathComponent("terminal.html"), allowingReadAccessTo: dir)
            model?.reseed(termId)
        }

        func applyHiddenInsets(_ insets: EdgeInsets) {
            hiddenInsets = insets
            guard ready else { return }
            let px = (top: Int(insets.top), bottom: Int(insets.bottom))
            guard lastAppliedInsets.map({ $0 != px }) ?? true else { return }
            lastAppliedInsets = px
            web?.evaluateJavaScript("window.lpmSetInsets(\(px.top), \(px.bottom))")
        }

        func applyFontSize(_ px: Int) {
            fontSize = px
            guard ready, px != lastAppliedFontSize else { return }
            lastAppliedFontSize = px
            web?.evaluateJavaScript("window.lpmSetFontSize(\(px))")
        }

        /// Push the theme both to the page (xterm colors + page ground) and to the
        /// web view's own background, so the surface behind the page matches too.
        func applyTheme(_ theme: TerminalTheme) {
            self.theme = theme
            web?.backgroundColor = theme.uiBackground
            web?.scrollView.backgroundColor = theme.uiBackground
            guard ready, theme.rawValue != lastAppliedThemeKey else { return }
            lastAppliedThemeKey = theme.rawValue
            web?.evaluateJavaScript(
                "window.lpmSetTheme('\(theme.background)','\(theme.foreground)','\(theme.cursor)','\(theme.selection)','\(theme.ansi)')"
            )
        }

        /// What a hold-to-select bar button asked for.
        private func selected(_ action: String?, text: String?) {
            switch (action, text) {
            case ("began", _):
                Haptics.tap()
            case ("copy", let text?):
                UIPasteboard.general.string = text
                Haptics.success()
            case ("prompt", let text?):
                onAddToPrompt?(text)
            case ("find", let text?):
                find?.open(query: text)
            default:
                break
            }
        }

        func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
            switch msg.name {
            case "input":
                if let text = msg.body as? String { model?.typeText(termId, text) }
            case "enter":
                if let d = msg.body as? [String: Any], let again = d["again"] as? Bool {
                    model?.pressEnter(termId, again: again)
                }
            case "resize":
                if let d = msg.body as? [String: Any],
                   let cols = d["cols"] as? Int, let rows = d["rows"] as? Int {
                    lastCols = cols
                    lastRows = rows
                    if drove { ptySize = (cols, rows) }
                    if !left { model?.resize(termId, cols: cols, rows: rows) }
                }
            case "openPath":
                if let d = msg.body as? [String: Any], let paths = d["paths"] as? [String], !paths.isEmpty {
                    onOpenPath?(paths, d["line"] as? Int ?? 0)
                }
            case "extent":
                if let d = msg.body as? [String: Any], let bottom = d["bottom"] as? Double {
                    textExtent?.bottom = CGFloat(bottom)
                    textExtent?.fillsOnGrow = d["fills"] as? Bool ?? true
                }
            case "find":
                if let d = msg.body as? [String: Any] {
                    find?.found(index: d["index"] as? Int ?? -1, count: d["count"] as? Int ?? 0)
                }
            case "selection":
                if let d = msg.body as? [String: Any] { selected(d["action"] as? String, text: d["text"] as? String) }
            case "lastCommand":
                lastOutput?.command = msg.body as? String ?? ""
            case "openURL":
                // The text comes from whatever the terminal printed: open web links only.
                if let s = msg.body as? String, let url = URL(string: s),
                   let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" {
                    UIApplication.shared.open(url)
                }
            case "submitted":
                guard delivering.count > unsent.count else { break }
                let text = delivering.removeFirst()
                let held = (msg.body as? [String: Any])?["held"] as? String
                model?.promptWent(text, in: termId, project: project, heldBy: held.map(PromptHold.init(page:)))
            case "ready":
                ready = true
                delivering = unsent
                applyHiddenInsets(hiddenInsets)
                // Apply font/theme before the seed so the first paint uses them.
                applyFontSize(fontSize)
                applyTheme(theme)
                followed = (0, 0)
                follow()
                // Seed first (full snapshot), then any output that arrived after it.
                // No auto-focus: opening a terminal shouldn't raise the keyboard —
                // the user taps the terminal when they want to type.
                if let s = pendingSeed { pendingSeed = nil; evalSeed(s.data, cols: s.cols) }
                flush()
                keeper.pageReady()
            default:
                break
            }
        }
    }
}
