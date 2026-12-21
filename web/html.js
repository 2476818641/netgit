const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// For text nodes and quoted attributes only. Shared by the builder and Worker.
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
}
