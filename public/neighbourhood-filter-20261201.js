const words = value => value.toLocaleLowerCase().normalize('NFKD')
  .replace(/\p{Diacritic}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function neighbourhoodMatches(name, query) {
  const nameWords = words(name);
  return words(query).split(' ').every(term => nameWords.includes(term));
}

const directory = document.querySelector('.place-directory');
const search = directory?.querySelector('.place-filter');
if (search) {
  const input = search.querySelector('input');
  const empty = directory.querySelector('.place-filter-result');
  const groups = [...directory.querySelectorAll('.place-directory-group')].map(section => ({
    section,
    cards: [...section.querySelectorAll('.place-card')].map(card => ({card, name: card.textContent}))
  }));

  function filter() {
    let matches = 0;
    const query = input.value.trim();
    directory.toggleAttribute('data-filtering', Boolean(query));
    for (const {section, cards} of groups) {
      let groupCount = 0;
      for (const {card, name} of cards) {
        card.hidden = !neighbourhoodMatches(name, query);
        if (!card.hidden) groupCount++;
      }
      section.hidden = groupCount === 0;
      matches += groupCount;
    }
    empty.hidden = matches !== 0;
  }

  function restore() {
    input.value = new URL(location.href).searchParams.get('q') || '';
    filter();
  }

  search.hidden = false;
  input.addEventListener('input', () => {
    const url = new URL(location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim());
    else url.searchParams.delete('q');
    history.replaceState(history.state, '', url);
    filter();
  });
  search.addEventListener('submit', event => event.preventDefault());
  window.addEventListener('pageshow', restore);
  restore();
}
