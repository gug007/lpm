import SwiftUI
import UIKit

/// The terminal color schemes, mirroring the desktop app's `terminal-themes.ts`
/// so a theme picked here looks the same as on the Mac.
///
/// `.default` is the phone's own true-black OLED look (the Mac's default is a
/// lighter #1a1a1a); every other case matches the desktop values exactly. The
/// out-of-the-box selection is `TerminalPrefs.defaultTheme` (Claude Dark).
enum TerminalTheme: String, CaseIterable, Identifiable {
    case `default` = "default"
    case oneDark = "one-dark"
    case monokai = "monokai"
    case dracula = "dracula"
    case nord = "nord"
    case solarizedDark = "solarized-dark"
    case githubDark = "github-dark"
    case claudeDark = "claude-dark"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .default: return "Default"
        case .oneDark: return "One Dark"
        case .monokai: return "Monokai"
        case .dracula: return "Dracula"
        case .nord: return "Nord"
        case .solarizedDark: return "Solarized Dark"
        case .githubDark: return "GitHub Dark"
        case .claudeDark: return "Claude Dark"
        }
    }

    var background: String {
        switch self {
        case .default: return "#000000"
        case .oneDark: return "#282c34"
        case .monokai: return "#272822"
        case .dracula: return "#282a36"
        case .nord: return "#2e3440"
        case .solarizedDark: return "#002b36"
        case .githubDark: return "#0d1117"
        case .claudeDark: return "#2b2b2b"
        }
    }

    var foreground: String {
        switch self {
        case .default: return "#cccccc"
        case .oneDark: return "#abb2bf"
        case .monokai: return "#f8f8f2"
        case .dracula: return "#f8f8f2"
        case .nord: return "#d8dee9"
        case .solarizedDark: return "#839496"
        case .githubDark: return "#c9d1d9"
        case .claudeDark: return "#c8c8c8"
        }
    }

    var cursor: String {
        switch self {
        case .default: return "#cccccc"
        case .oneDark: return "#528bff"
        case .monokai: return "#f8f8f0"
        case .dracula: return "#f8f8f2"
        case .nord: return "#d8dee9"
        case .solarizedDark: return "#839496"
        case .githubDark: return "#c9d1d9"
        case .claudeDark: return "#c8c8c8"
        }
    }

    var selection: String {
        switch self {
        case .default: return "#444444"
        case .oneDark: return "#3e4451"
        case .monokai: return "#49483e"
        case .dracula: return "#44475a"
        case .nord: return "#434c5e"
        case .solarizedDark: return "#073642"
        case .githubDark: return "#1f2937"
        case .claudeDark: return "#484848"
        }
    }

    /// The 16 colors programs print in, black to bright white, split by spaces.
    var ansi: String {
        switch self {
        case .default:
            return "#000000 #c91b00 #00c200 #c7c400 #3b8eea #c930c7 #00c5c7 #c7c7c7"
                + " #686868 #ff6e67 #5ffa68 #fffc67 #83a5d6 #ff77ff #60fdff #ffffff"
        case .oneDark:
            return "#21252b #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #abb2bf"
                + " #767676 #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #d7dae0"
        case .monokai:
            return "#272822 #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f8f8f2"
                + " #75715e #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f9f8f5"
        case .dracula:
            return "#21222c #ff5555 #50fa7b #f1fa8c #bd93f9 #ff79c6 #8be9fd #f8f8f2"
                + " #6272a4 #ff6e6e #69ff94 #ffffa5 #d6acff #ff92df #a4ffff #ffffff"
        case .nord:
            return "#3b4252 #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #88c0d0 #e5e9f0"
                + " #616e88 #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #8fbcbb #eceff4"
        case .solarizedDark:
            return "#073642 #dc322f #859900 #b58900 #268bd2 #d33682 #2aa198 #eee8d5"
                + " #586e75 #cb4b16 #586e75 #657b83 #839496 #6c71c4 #93a1a1 #fdf6e3"
        case .githubDark:
            return "#484f58 #ff7b72 #3fb950 #d29922 #58a6ff #bc8cff #39c5cf #b1bac4"
                + " #6e7681 #ffa198 #56d364 #e3b341 #79c0ff #d2a8ff #56d4dd #ffffff"
        case .claudeDark:
            return "#1f1f1f #e0796f #93b77e #d6b26a #8ab4d8 #c79bd1 #7fbfb8 #c8c8c8"
                + " #8a8a8a #f09a8c #b0d29b #ecca86 #a9cdec #ddb7e5 #9dd8d1 #f5f4ef"
        }
    }

    /// The background as a UIColor, for the web view's ground and the surrounding
    /// SwiftUI chrome (nav bar, safe area) so they read as one continuous surface.
    var uiBackground: UIColor { UIColor(hexString: background) }

    /// The background as a SwiftUI Color.
    var backgroundColor: Color { Color(uiColor: uiBackground) }

    /// The foreground as a SwiftUI Color, for the settings preview swatch.
    var foregroundColor: Color { Color(uiColor: UIColor(hexString: foreground)) }
}

/// Storage keys and bounds for the phone-local terminal preferences (font size +
/// theme). These live on the phone — the terminal is this device's own view — the
/// same way `AppearanceMode` does.
enum TerminalPrefs {
    static let fontSizeKey = "terminalFontSize"
    static let themeKey = "terminalTheme"
    static let defaultFontSize = 12
    static let minFontSize = 8
    static let maxFontSize = 24
    static let defaultTheme: TerminalTheme = .claudeDark

    /// The stored theme, defaulting to Claude Dark; unknown values fall back too.
    static func theme(_ raw: String) -> TerminalTheme {
        TerminalTheme(rawValue: raw) ?? defaultTheme
    }
}

private extension UIColor {
    /// Parse a `#rrggbb` (or `rrggbb`) hex string into an opaque color. Falls back
    /// to black on any malformed input so a bad value can't crash the terminal.
    convenience init(hexString: String) {
        let hex = hexString.hasPrefix("#") ? String(hexString.dropFirst()) : hexString
        var rgb: UInt64 = 0
        guard hex.count == 6, Scanner(string: hex).scanHexInt64(&rgb) else {
            self.init(red: 0, green: 0, blue: 0, alpha: 1)
            return
        }
        self.init(
            red: CGFloat((rgb >> 16) & 0xFF) / 255,
            green: CGFloat((rgb >> 8) & 0xFF) / 255,
            blue: CGFloat(rgb & 0xFF) / 255,
            alpha: 1
        )
    }
}
