// Fills in the contact address on the legal pages when the deployment has one configured.
fetch('/api/status').then(r => (r.ok ? r.json() : null)).then(st => {
  if (!st || !st.contact) return;
  document.querySelectorAll('[data-contact]').forEach(el => {
    const a = document.createElement('a');
    a.href = 'mailto:' + st.contact; a.textContent = st.contact;
    el.replaceChildren(a);
  });
}).catch(() => {});
