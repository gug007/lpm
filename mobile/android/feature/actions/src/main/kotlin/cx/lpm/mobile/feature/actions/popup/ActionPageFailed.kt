package cx.lpm.mobile.feature.actions.popup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.CopyRow
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ActionPageFailure
import cx.lpm.mobile.feature.actions.R

/**
 * In place of a mini app's page that couldn't be made (iOS `ActionPageFailedView`): what
 * it's made from, what went wrong, and the ways on: an agent in a new tab ([fixRows]),
 * another try, a copy.
 */
@Composable
internal fun ActionPageFailed(
    name: String,
    failure: ActionPageFailure,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    fixRows: (@Composable () -> Unit)? = null
) {
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Heading(name, failure)
        Said(failure)
        if (fixRows != null) ListCard { fixRows() }
        ListCard {
            ButtonRow(
                text = stringResource(R.string.page_failed_again),
                icon = painterResource(DesignR.drawable.ic_refresh),
                onClick = onRetry
            )
            CopyRow(
                label = stringResource(R.string.page_failed_copy),
                text = listOfNotNull(
                    failure.line.takeIf { failure.source.isNotEmpty() },
                    failure.said.takeIf { it.isNotEmpty() }
                ).joinToString("\n")
            )
        }
    }
}

@Composable
private fun Heading(name: String, failure: ActionPageFailure) {
    val colors = LpmTheme.colors
    Row(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_error),
            contentDescription = null,
            tint = colors.red,
            modifier = Modifier.size(22.dp)
        )
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                stringResource(R.string.page_failed_title, name),
                style = LpmTheme.typography.headline,
                color = colors.label
            )
            if (failure.command) {
                Text(
                    stringResource(R.string.page_failed_ended, failure.ended),
                    style = LpmTheme.typography.subheadline,
                    color = colors.secondaryLabel
                )
            }
        }
    }
}

/** What the page is made from, over what that said. */
@Composable
private fun Said(failure: ActionPageFailure) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
    SelectionContainer {
        Column(
            Modifier
                .fillMaxWidth()
                .clip(ListDefaults.CardShape)
                .background(colors.secondarySystemGroupedBackground)
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (failure.source.isNotEmpty()) {
                Text(failure.line, style = style, color = colors.secondaryLabel)
            }
            Text(
                failure.said.ifEmpty { stringResource(R.string.page_failed_silent) },
                style = style,
                color = if (failure.said.isEmpty()) colors.secondaryLabel else colors.label
            )
        }
    }
}
