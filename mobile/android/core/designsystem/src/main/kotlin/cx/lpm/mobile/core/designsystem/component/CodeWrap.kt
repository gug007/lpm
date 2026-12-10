package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.compositionLocalOf

/**
 * Whether code blocks wrap their long lines, as the reader last picked with Wrap in a
 * block's header ([on], iOS `codeBlock.wrap`), and how to flip it. Without one, code
 * scrolls sideways and offers no Wrap.
 */
class CodeWrap(val on: Boolean, val toggle: () -> Unit)

val LocalCodeWrap = compositionLocalOf<CodeWrap?> { null }
