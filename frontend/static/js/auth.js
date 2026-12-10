/* HabitFlow — sign-in and registration pages. */
(() => {
  'use strict';

  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const $ = (sel, root = document) => root.querySelector(sel);
  const alertBox = $('#form-alert');

  function showAlert(message, kind = 'error') {
    alertBox.textContent = message;
    alertBox.classList.toggle('info', kind === 'info');
    alertBox.hidden = !message;
  }

  /** Writes field errors and focuses the first invalid field. Returns true if any. */
  function setErrors(form, errors) {
    form.querySelectorAll('[data-error-for]').forEach(el => { el.textContent = errors[el.dataset.errorFor] || ''; });
    for (const el of form.elements) if (el.name) el.setAttribute('aria-invalid', errors[el.name] ? 'true' : 'false');
    const first = Object.keys(errors)[0];
    if (first && form.elements[first]) form.elements[first].focus();
    return Boolean(first);
  }

  function setBusy(form, busy, label) {
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = busy;
    btn.innerHTML = '';
    if (busy) {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      spin.setAttribute('aria-hidden', 'true');
      btn.appendChild(spin);
    }
    const text = document.createElement('span');
    text.textContent = label;
    btn.appendChild(text);
  }

  async function postJSON(url, body) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      return { ok: false, status: 0, data: { detail: "Can't reach the HabitFlow server. Check your connection and try again." } };
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* no body */ }
    return { ok: res.ok, status: res.status, data };
  }

  /** Maps server-side validation errors ({field, message}) onto the form. */
  function serverFieldErrors(data, fields) {
    const errors = {};
    for (const e of (data && data.errors) || []) {
      if (fields.includes(e.field) && !errors[e.field]) errors[e.field] = e.message;
    }
    return errors;
  }

  // Show / hide password
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-toggle-password]');
    if (!btn) return;
    const input = document.getElementById(btn.dataset.togglePassword);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  // Clear a field's error as soon as the user edits it
  document.addEventListener('input', e => {
    const name = e.target.name;
    if (!name || e.target.getAttribute('aria-invalid') !== 'true') return;
    e.target.setAttribute('aria-invalid', 'false');
    const err = document.querySelector(`[data-error-for="${name}"]`);
    if (err) err.textContent = '';
  });

  // Messages passed from the app (e.g. after signing out)
  const params = new URLSearchParams(location.search);
  if (params.has('signedout')) showAlert('You have been signed out.', 'info');
  if (params.has('deleted')) showAlert('Your account and all of its data have been deleted.', 'info');
  if (params.has('signedout') || params.has('deleted')) history.replaceState(null, '', location.pathname);

  /* ---------------------------------------------------------- sign in */
  const loginForm = $('#login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (loginForm.dataset.busy) return;
      showAlert('');
      const f = loginForm.elements;
      const email = f.email.value.trim();
      const password = f.password.value;
      const errors = {};
      if (!email) errors.email = 'Enter your email address.';
      else if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
      if (!password) errors.password = 'Enter your password.';
      if (setErrors(loginForm, errors)) return;

      loginForm.dataset.busy = '1';
      setBusy(loginForm, true, 'Signing in…');
      const res = await postJSON('/api/auth/login', { email, password, remember: f.remember.checked });
      if (res.ok) { location.replace('/'); return; }
      delete loginForm.dataset.busy;
      setBusy(loginForm, false, 'Sign in');
      if (res.status === 422) setErrors(loginForm, serverFieldErrors(res.data, ['email', 'password']));
      showAlert(res.data.detail || 'Sign in failed. Please try again.');
      if (res.status === 401) { f.password.value = ''; f.password.focus(); }
    });
  }

  /* ---------------------------------------------------------- register */
  const regForm = $('#register-form');
  if (regForm) {
    const pw = regForm.elements.password;
    const meter = $('.strength');
    const rules = {
      length: v => v.length >= 8,
      letter: v => /[A-Za-z]/.test(v),
      number: v => /\d/.test(v),
    };
    const score = v => {
      if (!v) return 0;
      let s = 0;
      if (v.length >= 8) s++;
      if (v.length >= 12) s++;
      if (/[a-z]/.test(v) && /[A-Z]/.test(v)) s++;
      if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) s++;
      return Math.max(1, Math.min(4, s));
    };
    pw.addEventListener('input', () => {
      const v = pw.value;
      for (const li of document.querySelectorAll('[data-rule]')) li.classList.toggle('ok', rules[li.dataset.rule](v));
      meter.dataset.score = String(score(v));
    });

    regForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (regForm.dataset.busy) return;
      showAlert('');
      const f = regForm.elements;
      const name = f.name.value.trim().replace(/\s+/g, ' ');
      const email = f.email.value.trim().toLowerCase();
      const password = f.password.value;
      const errors = {};
      if (!name) errors.name = 'Enter your name.';
      if (!email) errors.email = 'Enter your email address.';
      else if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
      if (!rules.length(password)) errors.password = 'Use at least 8 characters.';
      else if (!rules.letter(password) || !rules.number(password)) errors.password = 'Include at least one letter and one number.';
      else if (password.toLowerCase() === email) errors.password = "Your password can't be the same as your email.";
      if (!errors.password && f.confirm.value !== password) errors.confirm = "Passwords don't match.";
      if (setErrors(regForm, errors)) return;

      regForm.dataset.busy = '1';
      setBusy(regForm, true, 'Creating account…');
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const res = await postJSON('/api/auth/register', {
        name, email, password, sample: f.sample.checked, today, tzOffset: now.getTimezoneOffset(),
      });
      if (res.ok) { location.replace('/'); return; }
      delete regForm.dataset.busy;
      setBusy(regForm, false, 'Create account');
      if (res.status === 409) { setErrors(regForm, { email: res.data.detail }); return; }
      if (res.status === 422) {
        const fieldErrs = serverFieldErrors(res.data, ['name', 'email', 'password']);
        if (Object.keys(fieldErrs).length) { setErrors(regForm, fieldErrs); return; }
      }
      showAlert(res.data.detail || 'Could not create your account. Please try again.');
    });
  }
})();
