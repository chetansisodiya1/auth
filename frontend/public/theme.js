// Apply the saved theme before first paint, including on a hard refresh.
try {
  const theme = localStorage.getItem('chetqn.theme')
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme
} catch {
  // Private browsing can disable storage. CSS still respects the OS preference.
}
