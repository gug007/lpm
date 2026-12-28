package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

private const val PROMPT_UNREAD =
    "The whole prompt couldn't be read, so nothing was rewound. Try again in a moment."

/**
 * A rewind from the conversation: the prompt asked about, the Mac at work on it,
 * and what went wrong. Once it goes back, the prompt goes to the composer, with its
 * pictures.
 */
@Stable
internal class ConversationRewindState(
    private val scope: CoroutineScope,
    private val run: suspend (ConversationRewind.Plan, Boolean) -> String?,
    /** The plan with its checkpoint kept only when lpm can put back every file it names. */
    private val lpmFiles: suspend (ConversationRewind.Plan) -> ConversationRewind.Plan,
    /** All a prompt says, read before Claude forgets it; null when it couldn't be. */
    private val whole: suspend (ConversationItem) -> String?,
    private val onRewound: (prompt: String, plan: ConversationRewind.Plan) -> Unit
) {
    private var item: ConversationItem? = null
    var asking by mutableStateOf<ConversationRewind.Plan?>(null)
    var busy by mutableStateOf(false)
    var failure by mutableStateOf<String?>(null)

    fun ask(items: List<ConversationItem>, item: ConversationItem) {
        val plan = ConversationRewind.plan(items, item.id) ?: return
        this.item = item
        scope.launch { asking = lpmFiles(plan) }
    }

    private fun go(plan: ConversationRewind.Plan, code: Boolean) {
        asking = null
        busy = true
        scope.launch {
            val prompt = item?.let { whole(it) }
            val error = if (prompt == null) PROMPT_UNREAD else run(plan, code)
            busy = false
            if (error == null) onRewound(prompt.orEmpty(), plan) else failure = error
        }
    }

    @Composable
    fun Shown(modifier: Modifier = Modifier) {
        asking?.let { plan -> ConversationRewindPrompt(plan, { go(plan, it) }, { asking = null }) }
        failure?.let { ConversationRewindFailed(it) { failure = null } }
        if (busy) ConversationRewinding(modifier)
    }
}

/** Claude Code going back to before a prompt, which takes a few seconds. */
@Composable
internal fun ConversationRewinding(modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .padding(bottom = 12.dp)
            .background(colors.secondarySystemBackground, CircleShape)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ActivityIndicator()
        Text(
            text = stringResource(R.string.conversation_rewinding),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label
        )
    }
}

@Composable
internal fun rememberConversationRewind(
    viewModel: ConversationViewModel,
    lpmFiles: suspend (ConversationRewind.Plan) -> ConversationRewind.Plan,
    onPutBack: (text: String, item: String, images: Int) -> Unit
): ConversationRewindState {
    val scope = rememberCoroutineScope()
    val putBack by rememberUpdatedState(onPutBack)
    return remember(viewModel) {
        ConversationRewindState(
            scope,
            viewModel::rewind,
            lpmFiles,
            viewModel::readWholePrompt
        ) { prompt, plan -> putBack(prompt, plan.item, plan.images) }
    }
}
