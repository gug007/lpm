(action, kind) => {
  const shown = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  };
  const words = (el) =>
    [el.name, el.id, el.getAttribute("aria-label"), el.placeholder, el.getAttribute("data-testid")].join(" ");
  const auto = (el) => (el.getAttribute("autocomplete") || "").toLowerCase();
  const textual = (el) => ["text", "email", "tel", "number", ""].includes(el.type);
  const isCode = (el) =>
    textual(el) &&
    (auto(el).includes("one-time-code") ||
      /\b(otp|totp|2fa|mfa|one.?time|verification.?code|auth.?code|security.?code|passcode|code)\b/i.test(words(el)));

  if (action === "probe") {
    for (const el of document.querySelectorAll("[data-lpm-fill]")) el.removeAttribute("data-lpm-fill");
    const inputs = [...document.querySelectorAll("input")].filter(shown);
    const pass = inputs.find((el) => el.type === "password" && !auto(el).includes("new-password"));
    const form = pass && pass.form;
    const candidates = inputs.filter((el) => textual(el) && !isCode(el) && (!form || el.form === form));
    const named = (el) =>
      /username|email/.test(auto(el)) ||
      el.type === "email" ||
      /user|email|e-mail|login|account|identifier/i.test(words(el));
    let user = candidates.find(named);
    if (!user && pass)
      user = candidates.filter((el) => el.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    const code = pass ? null : inputs.find(isCode);
    if (user) user.setAttribute("data-lpm-fill", "user");
    if (pass) pass.setAttribute("data-lpm-fill", "pass");
    if (code) code.setAttribute("data-lpm-fill", "code");
    const captcha = !!document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile',
    );
    const shownText = ((document.body && document.body.innerText) || "").slice(0, 4000);
    const waits =
      /check your (phone|device)|approve (the |this |your )?(sign.?in|log.?in|request)|sent (you )?an? (sign.?in )?(request|notification|push|prompt)|push (notification )?sent|duo push|tap (yes|approve)|enter the number shown|waiting for (your )?(approval|confirmation)|(insert|touch|use) your (security key|passkey)/i.test(
        shownText,
      );
    return {
      host: location.host,
      href: location.href,
      ready: document.readyState,
      user: !!user,
      filled: user ? user.value : "",
      pass: !!pass,
      code: !!code,
      captcha,
      waits,
    };
  }

  const el = document.querySelector(`[data-lpm-fill="${kind}"]`);
  if (!el) return false;
  if (action === "focus") {
    el.scrollIntoView({ block: "center" });
    el.focus();
    if (el.select) el.select();
    return document.activeElement === el;
  }
  if (action === "click") {
    const root = el.form || document;
    const buttons = [...root.querySelectorAll('button, input[type="submit"], [role="button"]')].filter(shown);
    const pick =
      buttons.find((b) => b.type === "submit") ||
      buttons.find((b) => /sign.?in|log.?in|continue|next|submit|verify/i.test(b.textContent || b.value || ""));
    if (!pick) return false;
    pick.click();
    return true;
  }
  return false;
};
