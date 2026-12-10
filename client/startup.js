/* Startup presentation & initial theme detection before first paint. */
(() => {
  const authLink = new URLSearchParams(location.search);
  if (authLink.get('userId') && authLink.get('secret')) {
    window.LearnSimAuthRedirect = {
      userId: authLink.get('userId'),
      secret: authLink.get('secret'),
      mode: authLink.get('mode')
    };
    history.replaceState({}, document.title, location.pathname + (authLink.get('activity') ? '?activity=' + encodeURIComponent(authLink.get('activity')) : ''));
  }

  let dismissed = false;
  try {
    const savedTheme = localStorage.getItem('learnsim_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = savedTheme ? savedTheme === 'dark' : prefersDark;
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('light', !isDark);
  } catch {
    document.documentElement.classList.add('light');
  }

  function dismiss() {
    const splash = document.getElementById('startupSplash');
    if (!splash) return;
    dismissed = true;
    splash.hidden = true;
  }

  window.LearnSimStartup = {
    ready() {
      dismiss();
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (dismissed) return;
    setTimeout(() => {
      const label = document.getElementById('startupStatus');
      if (label && !dismissed) label.textContent = 'Almost ready…';
    }, 2500);
  });
})();
