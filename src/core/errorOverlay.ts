/** Shows uncaught errors on screen. Imported first so it also covers start-up. */
window.addEventListener('error', (e: ErrorEvent) => {
  const box = document.getElementById('errbox');
  if (!box) return;
  box.style.display = 'block';
  box.textContent = `Error: ${e.message || e.type}`;
});
