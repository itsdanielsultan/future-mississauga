const key = 'fm-section-return';
const main = document.getElementById('main');
const header = document.querySelector('header.site-header');
const pageURL = () => window.fmLocal?.historyURL() || new URL(location.href);
const current = pageURL();

const sections = {
  'index.html': 'home', 'neighbourhoods.html': 'neighbourhoods', 'model.html': 'buildings',
  'compare.html': 'compare views', 'film.html': 'the skyline film', 'gallery.html': 'the gallery',
  'social.html': 'the portrait gallery', 'updates.html': 'updates', 'downloads.html': 'downloads',
  'sources.html': 'sources and credits', 'contact.html': 'contact', 'explore.html': 'the 3D map',
  'review-renders.html': 'building studies', 'reference-updates.html': 'before and after',
  'study-notes.html': 'model notes', 'accuracy-review.html': 'model accuracy',
  'about.html': 'about Daniel Sultan', 'suggestions.html': 'suggestions'
};

function route(url) {
  return url.pathname.split('/').at(-1) || 'index.html';
}

function isSitePage(url) {
  return url.protocol === current.protocol && url.origin === current.origin &&
    new URL('.', url).pathname === new URL('.', current).pathname &&
    (Object.hasOwn(sections, route(url)) || /^(place|building|update)-[a-z0-9-]+\.html$/.test(route(url)));
}

function plainClick(event) {
  return event.button === 0 && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
}

function rememberSource(address) {
  const destination = new URL(address, document.baseURI);
  const source = pageURL();
  // Hash navigation belongs to the section's own controls and history.
  if (!isSitePage(destination) || (destination.pathname === source.pathname && destination.search === source.search)) return;
  const title = main.querySelector('h1')?.textContent.trim();
  const name = route(source) === 'model.html' && source.searchParams.has('model') ? title :
    sections[route(source)] || title;
  if (!name) return;
  try {
    sessionStorage.setItem(key, JSON.stringify({from: source.href, to: destination.href, name,
      entry: window.navigation?.currentEntry?.key}));
  } catch { /* Real links still work with storage disabled. */ }
}

function incomingSource() {
  try {
    const saved = history.state?.sectionReturn;
    if (saved && isSitePage(new URL(saved.from))) return saved;
    const record = JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    if (!record || record.to !== current.href || !document.referrer) return null;
    const source = new URL(record.from);
    const referrer = new URL(document.referrer);
    if (!isSitePage(source) || source.origin !== referrer.origin || source.pathname !== referrer.pathname || source.search !== referrer.search) return null;
    record.historyLength = history.length;
    history.replaceState({...history.state, sectionReturn:record}, '');
    return record;
  } catch { return null; }
}

function fallbackLink() {
  const existing = document.querySelector('.site-return > a, [data-back-to-region], [data-updates-back]');
  if (existing) return existing;
  const profile = main.querySelector('.profile-breadcrumb');
  if (profile) {
    const area = profile.querySelector('[data-neighbourhood-return]');
    const parent = profile.querySelector('[data-directory-back]');
    const url = new URL(parent.href);
    for (const key of ['q', 'area', 'view', 'all']) {
      const value = current.searchParams.get(key);
      if (value) url.searchParams.set(key, value);
    }
    return area && area.dataset.neighbourhoodReturn === current.searchParams.get('from') ?
      {href: area.href, textContent: area.textContent} : {href: url.href, textContent: 'buildings'};
  }
  if (route(current) === 'model.html' && current.searchParams.has('model')) {
    const url = new URL(current);
    url.searchParams.delete('model');
    const parent = main.querySelector('.building-back');
    parent.href = url.href;
    parent.textContent = 'Back to buildings';
    return parent;
  }
  if (route(current) === 'explore.html' && current.searchParams.has('district')) {
    const district = current.searchParams.get('district');
    const anchor = /^[a-z0-9-]+$/.test(district) && district !== 'citywide' ? '#area-' + district : '';
    return {href: 'neighbourhoods.html' + anchor, textContent: 'neighbourhoods'};
  }
  return null;
}

function mountReturn() {
  const source = incomingSource();
  const fallback = fallbackLink();
  if (!source && !fallback) return;

  let row = document.querySelector('.site-return');
  if (!row) {
    row = document.createElement('nav');
    row.className = 'site-return';
    row.setAttribute('aria-label', 'Return navigation');
    header.after(row);
  }
  row.toggleAttribute('data-anchored-return', Boolean(current.hash));
  const link = fallback instanceof HTMLAnchorElement ? fallback : document.createElement('a');
  const relativeLabel = fallback?.textContent.replace(/^\s*(?:←\s*|Back to\s*)+/i, '').trim();
  const label = document.createElement('span');
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '←';
  link.classList.remove('place-back', 'journal-back', 'building-back');
  link.href = source?.from || fallback.href;
  const name = source?.name || (relativeLabel === 'Neighbourhoods' ? 'neighbourhoods' : relativeLabel);
  label.textContent = 'Back to ' + name;
  link.replaceChildren(arrow, label);
  row.append(link);

  // Continue using each directory's native scroll and keyboard-focus restoration.
  if (source) link.addEventListener('click', event => {
    if (!plainClick(event)) return;
    event.stopImmediatePropagation();
    const navigation = window.navigation;
    const previous = source.entry && navigation?.entries().find(entry => entry.key === source.entry);
    if (previous && previous.index < navigation.currentEntry.index) {
      event.preventDefault();
      navigation.traverseTo(previous.key).finished.catch(() => location.assign(link.href));
    } else if (!source.entry && history.length > 1 && history.length === source.historyLength) {
      event.preventDefault();
      history.back();
    }
  }, {capture:true});
}

if (main && header) {
  mountReturn();
  document.addEventListener('click', event => {
    if (!plainClick(event)) return;
    const anchor = event.target.closest('main a[href]');
    if (anchor && !anchor.closest('dialog, [data-study-back], .building-back, .profile-breadcrumb') &&
        (!anchor.target || anchor.target === '_self') && !anchor.hasAttribute('download')) rememberSource(anchor.href);
  });
  document.addEventListener('fm:section-link', event => rememberSource(event.detail));
}
