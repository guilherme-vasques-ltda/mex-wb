var ENDPOINT = "";

(function () {
  var form = document.getElementById("cw-form");
  if (!form || !ENDPOINT) return;

  var email = form.elements.email;
  var consent = form.elements.consent;
  var lang = form.elements.lang;
  var button = form.querySelector("button[type=submit]");
  var err = document.getElementById("cw-err");
  var ok = document.getElementById("cw-ok");
  var data = form.dataset;

  email.disabled = false;
  consent.disabled = false;
  button.disabled = false;
  button.textContent = data.labelSend;
  document.getElementById("cw-soon").hidden = true;

  function clearErrors() {
    err.textContent = "";
    [email, consent].forEach(function (f) {
      f.removeAttribute("aria-invalid");
      f.removeAttribute("aria-describedby");
    });
  }

  function fail(field, message) {
    err.textContent = message;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", "cw-err");
      field.focus();
    }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    if (!email.value.trim() || !email.checkValidity()) return fail(email, data.badEmail);
    if (!consent.checked) return fail(consent, data.badConsent);

    var label = button.textContent;
    button.disabled = true;
    button.textContent = data.labelSending;
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 10000);

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.value.trim(), lang: lang.value, consent: true }),
      credentials: "omit",
      signal: ctl.signal
    })
      .then(function (res) {
        if (!res.ok) throw new Error("http_" + res.status);
        form.hidden = true;
        ok.textContent = data.ok;
        ok.focus();
      })
      .catch(function () {
        button.disabled = false;
        button.textContent = label;
        fail(null, data.err);
      })
      .then(function () { clearTimeout(timer); });
  });
})();
