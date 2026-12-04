import SwiftUI
import WebKit

/// An action popup's or app's page (PROTOCOL.md, Action popups): the Mac's HTML
/// loaded with no base URL, or under `ActionPageFiles.base` when it has files beside
/// it on the Mac, `bootstrap.js` run before its own scripts, and nothing more. The
/// page can't navigate away: a tapped web link, or one `lpm.open` asks
/// for, opens outside the app; anything else is dropped. Its one way to the app is
/// the `lpm` message handler, for `lpm.run` and `lpm.refresh`, and a run's result
/// comes back through `window.__lpmReply`. A refresh hands its new values to
/// `window.__lpmPush` without reloading the page.
struct ActionPopupWebView: UIViewRepresentable {
    @Environment(AppModel.self) private var model
    let project: String
    let html: String
    /// The token the page's own files are fetched under; nil when it has none.
    let files: String?
    /// What `window.lpm` starts with, as JSON. Built only for a load.
    let payload: () -> String
    /// The values the last refresh brought, as JSON. Built only for a push.
    let push: () -> String
    let page: Int
    let pushes: Int
    let onFailure: () -> Void
    /// What the page asks for, and where a run's result goes.
    let onAsk: (ActionPageAsk, @escaping (ActionPageRunResult) -> Void) -> Void

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        // Played as on the desktop: a sound the page loaded after a tap plays then.
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(context.coordinator.files, forURLScheme: ActionPageFiles.scheme)
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        config.userContentController.add(context.coordinator, name: ActionPopupPage.handler)
        context.coordinator.web = web
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        let coordinator = context.coordinator
        coordinator.onFailure = onFailure
        coordinator.onAsk = onAsk
        coordinator.files.model = model
        coordinator.files.project = project
        coordinator.files.token = files
        if coordinator.page != page {
            coordinator.page = page
            coordinator.pushes = pushes
            coordinator.load(html, payload: payload(), base: files == nil ? nil : ActionPageFiles.base, in: web)
        } else if coordinator.pushes != pushes {
            coordinator.pushes = pushes
            web.evaluateJavaScript("window.__lpmPush && window.__lpmPush(\(push()));", completionHandler: nil)
        }
    }

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        web.stopLoading()
        web.navigationDelegate = nil
        web.uiDelegate = nil
        web.configuration.userContentController.removeAllUserScripts()
        web.configuration.userContentController.removeScriptMessageHandler(forName: ActionPopupPage.handler)
        coordinator.onAsk = nil
        coordinator.files.cancelAll()
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var page = -1
        var pushes = 0
        var onFailure: (() -> Void)?
        var onAsk: ((ActionPageAsk, @escaping (ActionPageRunResult) -> Void) -> Void)?
        let files = ActionPageFiles()
        weak var web: WKWebView?
        /// The next main-frame navigation is the page's own load.
        private var loading = false

        func load(_ html: String, payload: String, base: URL?, in web: WKWebView) {
            let scripts = web.configuration.userContentController
            scripts.removeAllUserScripts()
            if let bootstrap = ActionPopupPage.bootstrap(payload) {
                scripts.addUserScript(WKUserScript(source: bootstrap, injectionTime: .atDocumentStart,
                                                   forMainFrameOnly: true))
            }
            scripts.addUserScript(WKUserScript(source: ActionPopupPage.viewport, injectionTime: .atDocumentEnd,
                                               forMainFrameOnly: true))
            loading = true
            web.loadHTMLString(html, baseURL: base)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            decisionHandler(policy(for: action))
        }

        private func policy(for action: WKNavigationAction) -> WKNavigationActionPolicy {
            let url = action.request.url
            let scheme = url?.scheme?.lowercased() ?? ""
            let isWeb = scheme == "http" || scheme == "https"
            if let url, url.fragment != nil,
               let document = url.absoluteString.split(separator: "#", omittingEmptySubsequences: false).first,
               document == "about:blank" || document == ActionPageFiles.base.absoluteString {
                return .allow
            }
            if action.navigationType == .linkActivated {
                if isWeb, let url { UIApplication.shared.open(url) }
                return .cancel
            }
            guard let frame = action.targetFrame else { return .cancel }
            if frame.isMainFrame {
                guard loading else { return .cancel }
                loading = false
                return .allow
            }
            return isWeb || ["about", "data", "blob", ActionPageFiles.scheme].contains(scheme) ? .allow : .cancel
        }

        /// `lpm.run` and `lpm.refresh` from the page itself, not a frame inside it.
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, let ask = ActionPageAsk(message.body) else { return }
            let id: String
            switch ask {
            case .run(let asked, _, _): id = asked
            case .refresh: id = ""
            }
            let page = self.page
            onAsk?(ask) { [weak self] result in
                guard let self, self.page == page else { return }
                self.web?.evaluateJavaScript("window.__lpmReply && window.__lpmReply(\(result.json(id: id)));",
                                             completionHandler: nil)
            }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            onFailure?()
        }

        /// `window.open`, which `lpm.open` calls from a tap: a web address opens
        /// outside the app, and the page never gets a window of its own.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url,
               ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
                UIApplication.shared.open(url)
            }
            return nil
        }
    }
}

/// The scripts a popup page gets from the app.
enum ActionPopupPage {
    private static let token = "__LPM_POPUP_PAYLOAD__"
    /// The message handler `bootstrap.js` posts to.
    static let handler = "lpm"

    private static let template: String? = try? String(
        contentsOf: TerminalWebPool.webDir.appendingPathComponent("popup/bootstrap.js"), encoding: .utf8)

    /// `bootstrap.js` with its payload in place of the token it's called with.
    static func bootstrap(_ payload: String) -> String? {
        template?.replacingOccurrences(of: token, with: payload)
    }

    /// A page with no viewport of its own is laid out at the sheet's width, as on
    /// the desktop, rather than as a 980-point desktop page.
    static let viewport = """
    (function () {
      if (document.querySelector('meta[name="viewport"]') || !document.head) return;
      var meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1';
      document.head.appendChild(meta);
    })();
    """
}
