package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The bar across the top of a terminal or a page while Find is open: the query, which
 * match is current ([index], from 0) out of how many, the previous and next match, and
 * Done. It takes the keyboard as it opens.
 */
@Composable
fun FindBar(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    index: Int,
    count: Int,
    onStep: (forward: Boolean) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    background: Color = LpmTheme.colors.tertiarySystemFill,
    buttonFill: Color = LpmTheme.colors.tertiarySystemFill
) {
    val colors = LpmTheme.colors
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    val summary = when {
        query.isEmpty() -> null
        count > 0 -> stringResource(R.string.find_count, index.coerceAtLeast(0) + 1, count)
        else -> stringResource(R.string.find_no_matches)
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(background, RoundedCornerShape(16.dp))
            .padding(start = 12.dp, end = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(R.drawable.ic_search),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(18.dp)
        )
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (query.isEmpty()) {
                Text(
                    placeholder,
                    style = LpmTheme.typography.body,
                    color = colors.tertiaryLabel
                )
            }
            BasicTextField(
                value = query,
                onValueChange = onQueryChange,
                singleLine = true,
                textStyle = LpmTheme.typography.body.copy(color = colors.label),
                cursorBrush = SolidColor(colors.label),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    imeAction = ImeAction.Search
                ),
                keyboardActions = KeyboardActions(onSearch = { onStep(true) }),
                modifier = Modifier.fillMaxWidth().focusRequester(focus)
            )
        }
        summary?.let {
            Text(
                it,
                style = LpmTheme.typography.footnote.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
        FindStepButton(R.drawable.ic_keyboard_arrow_up, R.string.find_previous, count, buttonFill) {
            onStep(false)
        }
        FindStepButton(R.drawable.ic_keyboard_arrow_down, R.string.find_next, count, buttonFill) {
            onStep(true)
        }
        TextButton(onClick = onDone) {
            Text(
                stringResource(R.string.find_done),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.blue
            )
        }
    }
}

@Composable
private fun FindStepButton(icon: Int, label: Int, count: Int, fill: Color, onClick: () -> Unit) {
    IconButton(onClick = onClick, enabled = count > 0, modifier = Modifier.size(36.dp)) {
        Icon(
            painterResource(icon),
            contentDescription = stringResource(label),
            tint = LpmTheme.colors.label,
            modifier = Modifier
                .size(30.dp)
                .background(fill, CircleShape)
                .padding(6.dp)
        )
    }
}
