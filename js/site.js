// Header: menu button on phones, and a mark on the section you are reading.
{
  const bar = document.querySelector('.bar'), button = bar.querySelector('.menu');
  const open = on => { bar.classList.toggle('open', on); button.setAttribute('aria-expanded', on); };
  button.addEventListener('click', () => open(!bar.classList.contains('open')));
  bar.querySelector('nav').addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  const links = [...bar.querySelectorAll('nav a:not(.cta)')], spots = links.map(a => document.getElementById(a.hash.slice(1)));
  const mark = () => {
    let now = -1;
    spots.forEach((s, i) => { if (s && s.offsetParent && s.getBoundingClientRect().top < innerHeight * .4) now = i; });
    if (innerHeight + scrollY > document.documentElement.scrollHeight - 80) now = links.length - 1;
    links.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  };
  let due = false;
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(() => { due = false; mark(); }); } }, { passive: true });
  mark();
}

// Contact: copy the email address.
document.querySelector('[data-copy]').addEventListener('click', async e => {
  const told = document.querySelector('.told');
  try { await navigator.clipboard.writeText(e.currentTarget.dataset.copy); told.textContent = 'The address is copied. You can paste it into your email.'; }
  catch { told.textContent = 'Please select the address above and copy it.'; }
});

// The time in the present job, counted with the first and the last month.
document.querySelectorAll('[data-since]').forEach(e => {
  const [y, m] = e.dataset.since.split('-').map(Number), d = new Date(), n = (d.getFullYear() - y) * 12 + d.getMonth() + 2 - m, a = Math.floor(n / 12), b = n % 12;
  e.textContent = [a && a + (a > 1 ? ' years' : ' year'), b && b + (b > 1 ? ' months' : ' month')].filter(Boolean).join(' ');
});
