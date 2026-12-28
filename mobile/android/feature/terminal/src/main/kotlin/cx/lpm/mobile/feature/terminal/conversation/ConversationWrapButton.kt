package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LocalCodeWrap
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** Wraps long lines, or runs them past the edge: a code block's Wrap, over a diff. */
@Composable
internal fun ConversationWrapButton(modifier: Modifier = Modifier) {
    val wrap = LocalCodeWrap.current ?: return
    val haptics = LocalHapticFeedback.current
    val toggle = rememberReaderToggle()
    Text(
        text = stringResource(R.string.conversation_wrap),
        style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
        color = if (wrap.on) LpmTheme.colors.tint else LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        modifier = modifier
            .then(toggle.place)
            .heightIn(min = 28.dp)
            .clickable(role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                toggle(opens = !wrap.on)
                wrap.toggle()
            }
            .semantics { selected = wrap.on }
            .padding(horizontal = 6.dp)
            .wrapContentHeight()
    )
}
