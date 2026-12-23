// Runs before first paint so a visitor's chosen look never flashes the wrong colours.
{
  let look = null;
  try { look = localStorage.getItem('jh-look'); } catch {}
  if (!['banknote', 'ultraviolet', 'blueprint', 'print', 'console'].includes(look)) {
    look = matchMedia('(prefers-color-scheme:dark)').matches ? 'ultraviolet' : 'banknote';
  }
  document.documentElement.dataset.look = look;
}
