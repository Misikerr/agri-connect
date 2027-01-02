(function () {
  const statusPill = document.getElementById('api-status');
  const statusText = document.getElementById('api-status-text');
  const isLocalApi =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.endsWith('.onrender.com');
  const healthUrl = isLocalApi ? '/health' : 'https://agri-connect-iq8x.onrender.com/health';

  async function checkHealth() {
    if (!statusPill || !statusText) return;
    try {
      const response = await fetch(healthUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error('Non-200');
      const data = await response.json();
      if (data && data.status === 'ok') {
        statusPill.className = 'status-pill status-online';
        statusText.textContent = 'API Online';
        return;
      }
      throw new Error('Unexpected payload');
    } catch {
      statusPill.className = 'status-pill status-offline';
      statusText.textContent = 'API Waking Up';
    }
  }

  document.querySelectorAll('.copy-btn').forEach(button => {
    button.addEventListener('click', async () => {
      const value = button.getAttribute('data-copy');
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const input = document.createElement('input');
        input.value = value;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      const original = button.textContent;
      button.textContent = 'Copied!';
      button.classList.add('copied');
      setTimeout(() => {
        button.textContent = original || 'Copy';
        button.classList.remove('copied');
      }, 1400);
    });
  });

  void checkHealth();
})();
