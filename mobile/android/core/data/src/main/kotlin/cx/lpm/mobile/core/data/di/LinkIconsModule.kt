package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.linkicons.LinkIconStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** Site icons for the About links on project rows. */
@Module
@InstallIn(SingletonComponent::class)
object LinkIconsModule {
    @Provides
    @IntoSet
    fun linkIconStoreFactory(): SessionStore.Factory = SessionStore.Factory(::LinkIconStore)
}
