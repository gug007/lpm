package cx.lpm.mobile.core.ui.diff

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** [text] parsed and coloured off the main thread, as Git review does; null until then. */
@Composable
fun rememberParsedDiff(text: String, ext: String): ParsedDiff? {
    val parsed by produceState<ParsedDiff?>(null, text, ext) {
        value = withContext(Dispatchers.Default) { ParsedDiff.parse(text, ext) }
    }
    return parsed
}
