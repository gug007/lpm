package cx.lpm.mobile.feature.projects.about

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AboutLinks
import cx.lpm.mobile.feature.projects.R

/**
 * A project's About as it's typed: one line while empty, growing with its text up to
 * [maxLines], with the links it holds listed under it.
 */
@Composable
fun AboutField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    maxLines: Int = 8,
    textStyle: TextStyle = LpmTheme.typography.body,
    autoFocus: Boolean = false
) {
    val title = stringResource(R.string.about_title)
    val focus = remember { FocusRequester() }
    if (autoFocus) LaunchedEffect(Unit) { focus.requestFocus() }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        PlainTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = stringResource(R.string.about_placeholder),
            modifier = Modifier
                .fillMaxWidth()
                .focusRequester(focus)
                .semantics { contentDescription = title },
            textStyle = textStyle,
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Sentences,
                autoCorrectEnabled = false
            ),
            maxLines = maxLines
        )
        val links = remember(value) { AboutLinks.linksIn(value) }
        if (links.isNotEmpty()) AboutLinkChips(links)
    }
}

/** [AboutField] as a row of its own in a list section. */
@Composable
fun AboutFieldRow(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    maxLines: Int = 8,
    autoFocus: Boolean = false
) {
    ListRow(modifier) {
        AboutField(value, onValueChange, Modifier.weight(1f), maxLines, autoFocus = autoFocus)
    }
}
