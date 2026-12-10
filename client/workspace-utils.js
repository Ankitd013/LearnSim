/* Shared, dependency-free escaping, formatting, and profile helpers. */
(function (root) {
  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);

  const displayValue = (value) =>
    value != null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');

  function toCsv(columns, rows) {
    const cell = (value) => '"' + displayValue(value).replace(/"/g, '""') + '"';
    return [columns.map(cell).join(','), ...rows.map((row) => columns.map((col) => cell(row[col])).join(','))].join('\r\n');
  }

  function profileInitials(name, email) {
    if (!email && !name) return 'G';
    const source = String(name || (email ? email.split('@')[0] : 'U')).trim();
    const words = source.split(/\s+/u).filter(Boolean);
    return (
      words.length > 1
        ? Array.from(words[0])[0] + Array.from(words.at(-1))[0]
        : Array.from(words[0] || 'U').slice(0, 2).join('')
    ).toLocaleUpperCase();
  }

  const utils = { escapeHtml, displayValue, toCsv, profileInitials };
  if (typeof module !== 'undefined' && module.exports) module.exports = utils;
  else root.LearnSimUtils = utils;
})(typeof globalThis !== 'undefined' ? globalThis : this);
