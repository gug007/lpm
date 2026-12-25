package cx.lpm.mobile.feature.projects.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/**
 * Someone's words in a review comment, cut at [lines] until "Show more" opens them (iOS
 * `PrCommentText`). The button is there only when something is really cut.
 */
@Composable
internal fun PrCommentText(
    text: AnnotatedString,
    author: String,
    lines: Int,
    style: TextStyle,
    color: Color,
    modifier: Modifier = Modifier
) {
    var open by rememberSaveable { mutableStateOf(false) }
    var cut by remember { mutableStateOf(false) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = text,
            style = style,
            color = color,
            maxLines = if (open) Int.MAX_VALUE else lines,
            overflow = TextOverflow.Ellipsis,
            onTextLayout = { cut = if (open) it.lineCount > lines else it.hasVisualOverflow }
        )
        if (cut) {
            val label = stringResource(
                if (open) R.string.review_comment_less_of else R.string.review_comment_more_of,
                author
            )
            LinkButton(
                text = stringResource(
                    if (open) R.string.review_comment_less else R.string.review_comment_more
                ),
                onClick = { open = !open },
                modifier = Modifier.semantics { contentDescription = label },
                textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}
