package cx.lpm.mobile.feature.projects.about

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AboutLinks
import cx.lpm.mobile.feature.projects.R

/**
 * A project's About links on its row: up to three site icons, then "+N". A tap
 * ([onClick]) shows the About with every link.
 */
@Composable
fun ProjectLinkIcons(about: String, onClick: (() -> Unit)?, modifier: Modifier = Modifier) {
    val links = remember(about) { AboutLinks.linksIn(about) }
    if (links.isEmpty()) return
    val shown = links.take(AboutLinks.SHOWN_ON_ROW)
    val label = pluralStringResource(R.plurals.row_links, links.size, links.size)
    Row(
        modifier
            .then(
                if (onClick !=
                    null
                ) {
                    Modifier.clickable(role = Role.Button, onClick = onClick)
                } else {
                    Modifier
                }
            )
            .clearAndSetSemantics { contentDescription = label }
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        shown.forEach { LinkIconView(it) }
        if (links.size > shown.size) {
            Text(
                text = "+${links.size - shown.size}",
                style = LpmTheme.typography.caption1,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
