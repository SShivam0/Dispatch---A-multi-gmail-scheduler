function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function render(str, vars, { escape = false } = {}) {
  return String(str).replace(/{{\s*(\w+)\s*}}/g, (_, key) => {
    const v = vars[key] ?? '';
    return escape ? escapeHtml(v) : String(v);
  });
}

// Plain text bodies get line breaks; HTML bodies are left untouched.
function toHtml(body) {
  return /<\/?[a-z][\s\S]*>/i.test(body) ? body : body.replace(/\n/g, '<br>');
}

module.exports = { render, toHtml, escapeHtml };
