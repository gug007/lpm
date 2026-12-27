package cx.lpm.mobile.core.web

import androidx.compose.ui.graphics.Color

/**
 * The terminal color schemes, mirroring the desktop app's `terminal-themes.ts`
 * so a theme picked here looks the same as on the Mac.
 *
 * [Default] is the phone's own true-black OLED look (the Mac's default is a
 * lighter #1a1a1a); every other entry matches the desktop values exactly. The
 * out-of-the-box selection is [TerminalPrefs.DefaultTheme] (Claude Dark).
 */
enum class TerminalTheme(
    /** The stored value (Swift `rawValue`). */
    val id: String,
    val label: String,
    val background: String,
    val foreground: String,
    val cursor: String,
    val selection: String,
    /** The 16 colors programs print in, black to bright white, split by spaces. */
    val ansi: String
) {
    Default(
        "default",
        "Default",
        "#000000",
        "#cccccc",
        "#cccccc",
        "#444444",
        "#000000 #c91b00 #00c200 #c7c400 #3b8eea #c930c7 #00c5c7 #c7c7c7" +
            " #686868 #ff6e67 #5ffa68 #fffc67 #83a5d6 #ff77ff #60fdff #ffffff"
    ),
    OneDark(
        "one-dark",
        "One Dark",
        "#282c34",
        "#abb2bf",
        "#528bff",
        "#3e4451",
        "#21252b #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #abb2bf" +
            " #767676 #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #d7dae0"
    ),
    Monokai(
        "monokai",
        "Monokai",
        "#272822",
        "#f8f8f2",
        "#f8f8f0",
        "#49483e",
        "#272822 #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f8f8f2" +
            " #75715e #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f9f8f5"
    ),
    Dracula(
        "dracula",
        "Dracula",
        "#282a36",
        "#f8f8f2",
        "#f8f8f2",
        "#44475a",
        "#21222c #ff5555 #50fa7b #f1fa8c #bd93f9 #ff79c6 #8be9fd #f8f8f2" +
            " #6272a4 #ff6e6e #69ff94 #ffffa5 #d6acff #ff92df #a4ffff #ffffff"
    ),
    Nord(
        "nord",
        "Nord",
        "#2e3440",
        "#d8dee9",
        "#d8dee9",
        "#434c5e",
        "#3b4252 #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #88c0d0 #e5e9f0" +
            " #616e88 #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #8fbcbb #eceff4"
    ),
    SolarizedDark(
        "solarized-dark",
        "Solarized Dark",
        "#002b36",
        "#839496",
        "#839496",
        "#073642",
        "#073642 #dc322f #859900 #b58900 #268bd2 #d33682 #2aa198 #eee8d5" +
            " #586e75 #cb4b16 #586e75 #657b83 #839496 #6c71c4 #93a1a1 #fdf6e3"
    ),
    GitHubDark(
        "github-dark",
        "GitHub Dark",
        "#0d1117",
        "#c9d1d9",
        "#c9d1d9",
        "#1f2937",
        "#484f58 #ff7b72 #3fb950 #d29922 #58a6ff #bc8cff #39c5cf #b1bac4" +
            " #6e7681 #ffa198 #56d364 #e3b341 #79c0ff #d2a8ff #56d4dd #ffffff"
    ),
    ClaudeDark(
        "claude-dark",
        "Claude Dark",
        "#2b2b2b",
        "#c8c8c8",
        "#c8c8c8",
        "#484848",
        "#1f1f1f #e0796f #93b77e #d6b26a #8ab4d8 #c79bd1 #7fbfb8 #c8c8c8" +
            " #8a8a8a #f09a8c #b0d29b #ecca86 #a9cdec #ddb7e5 #9dd8d1 #f5f4ef"
    );

    /** The ground behind the page and the surrounding chrome, so they read as one surface. */
    val backgroundColor: Color get() = hexColor(background)

    /** For the settings preview swatch. */
    val foregroundColor: Color get() = hexColor(foreground)

    companion object {
        fun fromId(id: String?): TerminalTheme? = entries.firstOrNull { it.id == id }
    }
}

/**
 * Keys and bounds for the phone-local terminal preferences (font size + theme),
 * stored under the same keys as on iOS.
 */
object TerminalPrefs {
    const val FONT_SIZE_KEY = "terminalFontSize"
    const val THEME_KEY = "terminalTheme"
    const val DEFAULT_FONT_SIZE = 12
    const val MIN_FONT_SIZE = 8
    const val MAX_FONT_SIZE = 24
    val DefaultTheme = TerminalTheme.ClaudeDark

    /** The stored theme, defaulting to Claude Dark; unknown values fall back too. */
    fun theme(raw: String?): TerminalTheme = TerminalTheme.fromId(raw) ?: DefaultTheme
}

/** `#rrggbb` (or `rrggbb`) as an opaque color; black on malformed input, as on iOS. */
internal fun hexColor(hex: String): Color {
    val digits = hex.removePrefix("#")
    val rgb = digits.takeIf { it.length == 6 }?.toLongOrNull(16) ?: return Color.Black
    return Color(0xFF000000 or rgb)
}
