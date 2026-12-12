package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * Where a conversation with no entries shows why: it couldn't be read, or there's
 * nothing in it yet — or what the agent asks before it starts.
 */
@Composable
internal fun ConversationPlaceholder(
    state: ConversationUiState,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val error = state.error
    val start = state.start
    when {
        error != null -> EmptyState(
            title = stringResource(R.string.conversation_error),
            icon = painterResource(DesignR.drawable.ic_warning),
            modifier = modifier,
            description = { PlaceholderText(error) }
        )

        // An agent at work shows that instead, under where its answer will land.
        state.loaded && state.live -> Unit

        state.loaded && start != null -> ConversationStartAsk(
            start,
            actions,
            modifier.verticalScroll(rememberScrollState()).padding(16.dp).readable()
        )

        state.loaded -> actions.start?.invoke(modifier) ?: ConversationEmpty(modifier)
    }
}

/** A chat with nothing in it yet, and nothing to start it from. */
@Composable
internal fun ConversationEmpty(modifier: Modifier = Modifier) {
    EmptyState(
        title = stringResource(R.string.conversation_empty),
        icon = painterResource(DesignR.drawable.ic_chat_bubble),
        modifier = modifier,
        description = { PlaceholderText(stringResource(R.string.conversation_empty_detail)) }
    )
}

@Composable
private fun PlaceholderText(text: String) {
    Text(
        text = text,
        style = LpmTheme.typography.subheadline,
        color = LpmTheme.colors.secondaryLabel,
        textAlign = TextAlign.Center
    )
}
