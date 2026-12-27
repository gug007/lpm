package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

private val ButtonShape = RoundedCornerShape(6.dp)

/**
 * The amber line over the message box while what's in it is for the agent's question: what
 * it goes as, what [about], the ways to send it in [buttons], and a way out, which [close]
 * names. It stops at [lines] of words.
 */
@Composable
internal fun ComposerAskLine(
    what: String,
    about: String,
    close: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    lines: Int = 1,
    buttons: (@Composable () -> Unit)? = null
) {
    val colors = LpmTheme.colors
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.orange.copy(alpha = 0.1f), BannerShape)
            .padding(start = 10.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_edit),
                contentDescription = null,
                tint = colors.orange,
                modifier = Modifier.size(15.dp)
            )
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.orange, fontWeight = FontWeight.Medium)) {
                        append(what)
                    }
                    if (about.isNotEmpty()) append(" · $about")
                },
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel,
                maxLines = lines,
                overflow = TextOverflow.Ellipsis
            )
            BannerButton(
                enabled = true,
                onClick = onClose,
                modifier = Modifier.semantics { contentDescription = close }
            ) {
                Box(Modifier.size(28.dp), contentAlignment = Alignment.Center) {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_close),
                        contentDescription = null,
                        tint = colors.secondaryLabel,
                        modifier = Modifier.size(15.dp)
                    )
                }
            }
        }
        if (buttons != null) {
            FlowRow(
                Modifier.padding(start = 22.dp, bottom = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) { buttons() }
        }
    }
}

/** A way to send what's in the message box, on its line. */
@Composable
internal fun ComposerAskLineButton(text: String, enabled: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    BannerButton(enabled = enabled, onClick = onClick) {
        Box(
            Modifier
                .background(colors.label.copy(alpha = 0.08f), ButtonShape)
                .heightIn(min = 28.dp)
                .padding(horizontal = 10.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text,
                color = colors.label,
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}
