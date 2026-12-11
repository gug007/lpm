import { consentDefaultsScript, tagsRunScript } from "@/lib/consent";

const GA_ID = "G-ZDCK654G10";
const GOOGLE_ADS_ID = "AW-16987247563";

// What a Google ad's link carries, and where Google's own tag keeps that click,
// so a visitor who comes back later without the link still counts for the ad.
const AD_LINK = /[?&](gclid|gbraid|wbraid|dclid|gad_source|gad_campaignid)=/;
const AD_CLICK_COOKIE = /(^|; )_gcl_(aw|gb|ag|gs|dc)=/;

// Configuring Google Ads makes the tag fetch a second script, so only visitors
// an ad sent get it, at once. For everyone else Analytics waits until the page
// is idle or first used; events sent before then queue in dataLayer.
export const googleTagsScript = `
  if (${tagsRunScript}) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(){dataLayer.push(arguments);};
    ${consentDefaultsScript}
    var fromAd = ${AD_LINK}.test(location.search) || ${AD_CLICK_COOKIE}.test(document.cookie);
    var page = { page_location: location.href.split('#')[0] };
    gtag('js', new Date());
    gtag('config', '${GA_ID}', page);
    if (fromAd) gtag('config', '${GOOGLE_ADS_ID}', page);
    var loaded = false;
    var load = function () {
      if (loaded) return;
      loaded = true;
      var tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_ID}';
      document.head.appendChild(tag);
    };
    var loadWhenIdle = function () {
      if (window.requestIdleCallback) requestIdleCallback(load, { timeout: 3000 });
      else setTimeout(load, 1500);
    };
    if (fromAd) load();
    else {
      ['pointerdown', 'keydown', 'scroll'].forEach(function (name) {
        addEventListener(name, load, { once: true, passive: true, capture: true });
      });
      if (document.readyState === 'complete') loadWhenIdle();
      else addEventListener('load', loadWhenIdle, { once: true });
    }
  }
`;
