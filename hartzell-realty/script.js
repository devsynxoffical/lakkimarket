(function () {
  var doc = document.documentElement;
  doc.classList.remove('no-js');

  var MLS_URL = 'https://matrix.canopymls.com/Matrix/public/IDX.aspx?idx=ed693605';
  var EMAIL = 'HartzellCarmen@gmail.com';

  /* Header: transparent over the hero, solid once scrolled */
  var header = document.querySelector('.site-header');
  var overHero = header && header.hasAttribute('data-over-hero');
  function onScroll() {
    if (!header) return;
    header.classList.toggle('solid', !overHero || window.scrollY > 40);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobile menu */
  var menuBtn = document.querySelector('.menu-btn');
  if (menuBtn) {
    menuBtn.addEventListener('click', function () {
      var open = header.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    });
  }

  /* Reveal on scroll */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  /* Hero search: Buy opens the MLS search, Sell starts a home value request */
  var hero = document.querySelector('[data-hero-search]');
  if (hero) {
    var mode = 'buy';
    var input = hero.querySelector('input');
    var submit = hero.querySelector('button[type="submit"]');
    var tabs = document.querySelectorAll('.seg button');
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        mode = t.dataset.mode;
        tabs.forEach(function (o) { o.setAttribute('aria-selected', String(o === t)); });
        input.placeholder = mode === 'buy' ? 'City, neighborhood or ZIP' : 'Enter your home address';
        submit.textContent = mode === 'buy' ? 'Search' : 'Get my value';
      });
    });
    hero.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (mode === 'buy') {
        window.location.href = 'properties.html' + (q ? '?q=' + encodeURIComponent(q) : '');
      } else {
        window.location.href = 'sellers.html' + (q ? '?address=' + encodeURIComponent(q) : '') + '#report';
      }
    });
  }

  /* Home value mini forms carry the address to the report form */
  document.querySelectorAll('[data-value-form]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = f.querySelector('input').value.trim();
      window.location.href = 'sellers.html' + (q ? '?address=' + encodeURIComponent(q) : '') + '#report';
    });
  });

  /* Prefill from the query string */
  var params = new URLSearchParams(window.location.search);
  var addr = document.querySelector('[name="address"][data-prefill]');
  if (addr && params.get('address')) addr.value = params.get('address');
  var searched = document.querySelector('[data-searched]');
  if (searched && params.get('q')) {
    searched.textContent = 'Looking for "' + params.get('q') + '"? Enter it in the MLS search below.';
    searched.hidden = false;
  }
  var mls = document.querySelector('[data-mls]');
  if (mls) mls.src = MLS_URL;

  /* Lead forms: no backend yet, so they open a prefilled email to Carmen */
  document.querySelectorAll('form[data-mail]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var lines = [];
      new FormData(f).forEach(function (v, k) {
        if (String(v).trim()) lines.push(k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v);
      });
      var subject = f.dataset.mail || 'Website inquiry';
      window.location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
      var ok = f.querySelector('.form-ok');
      if (ok) ok.classList.add('show');
    });
  });

  var y = document.querySelector('[data-year]');
  if (y) y.textContent = new Date().getFullYear();
})();
