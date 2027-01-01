package cx.lpm.mobile.feature.actions.popup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import cx.lpm.mobile.core.web.PageFindController

/** Find on a mini app's page: whether its bar is open, and what's typed in it. */
internal class PageFind {
    val controller = PageFindController()
    var open by mutableStateOf(false)
        private set
    var query by mutableStateOf("")
        private set

    fun toggle() = if (open) close() else open = true

    fun type(text: String) {
        query = text
        controller.find(text)
    }

    fun close() {
        open = false
        query = ""
        controller.clear()
    }
}

@Composable
internal fun rememberPageFind(): PageFind = remember { PageFind() }
