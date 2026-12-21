(() => {
  // Without JavaScript the same document is readable in full, with anchor navigation.
  const q = selector => document.querySelector(selector);
  const search = q('#query'), jump = q('#jump'), status = q('#matches');
  const clear = q('.clear'), pager = q('.pager'), reader = q('#reader');
  const rules = document.body.dataset.page === 'rules';
  const links = Array.from(document.querySelectorAll('.toc a'));
  const tidy = str => str.toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim();
  const chapters = Array.from(document.querySelectorAll('.chapter'), section => {
    const title = tidy(section.querySelector('h2 span:last-child').textContent);
    const rows = Array.from(section.querySelectorAll('.item'), el => {
      const text = tidy(el.innerText || el.textContent) + ({R1:' rdm',R2:' vdm',R10:' nlr'}[el.id] || '');
      const range = el.querySelector('.tag')?.textContent.match(/^([A-Z]+)(\d+)\s*[–—-]\s*\1(\d+)$/i);
      const codes = (el.querySelector('.tag')?.textContent || el.id).toUpperCase().match(/[A-Z]+\d+(?:\.\d+)*/g) || [];
      return {el, text: title+' '+text, codes, range};
    });
    return {section, rows, title};
  });
  for (const a of links) jump.add(new Option(a.textContent.replace(/^(\d\d|•)/, '$1  '), a.hash));
  q('.book-tools').hidden = false;
  links[0].hidden = false;

  function show() {
    const query = tidy(search.value);
    const target = document.getElementById(location.hash.slice(1));
    const all = target?.id === 'all';
    const requested = target?.closest('.chapter') || chapters[0].section;
    const current = query || all ? null : requested;
    const exactCode = /^(?:r|c|pc|fv|ra|er|fo|es|vp|wc|cf|sv|p|sc)\d+(?:\.\d+)*$/.test(query) ? query.toUpperCase() : '';
    const tokens = query.split(/\s+/);
    let matches = 0;
    for (const {section, rows} of chapters) {
      let visible = 0;
      for (const {el,text,codes,range} of rows) {
        let include = !current || current === section;
        if (query) {
          if (exactCode) {
            const [, prefix, number] = /^([A-Z]+)(\d+)(?:\.\d+)*$/.exec(exactCode);
            const inRange = range && !exactCode.includes('.') && range[1] === prefix &&
              Number(number) >= Number(range[2]) && Number(number) <= Number(range[3]);
            include = codes.includes(exactCode) || inRange || (!rules && Array.from(el.querySelectorAll('.ref')).some(a => a.textContent === exactCode));
          } else {
            include = tokens.every(term => text.includes(term));
          }
        }
        el.hidden = !include;
        if (include) visible++;
      }
      section.hidden = !visible;
      matches += visible;
    }
    const id = current?.id || 'all';
    jump.value = '#'+id;
    for (const link of links) {
      if (link.hash === jump.value) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
    const active = q('.toc [aria-current]');
    const box = q('.toc');
    if (active && box.clientHeight) {
      const top = active.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (top < 0 || top + active.offsetHeight > box.clientHeight)
        box.scrollTop += top - (box.clientHeight - active.offsetHeight)/2;
    }
    clear.hidden = !search.value;
    q('#empty').hidden = !!matches;
    const unit = query ? 'match' : rules ? 'rule' : 'entry';
    const plural = query ? 'matches' : rules ? 'rules' : 'entries';
    status.textContent = matches + ' ' + (matches === 1 ? unit : plural);
    pager.hidden = !current;
    if (current) {
      const pos = chapters.findIndex(x => x.section === current);
      for (const [button, to, back] of [[q('#previous'), pos-1, true], [q('#next'), pos+1, false]]) {
        const chapter = chapters[to]?.section;
        button.hidden = !chapter;
        if (chapter) {
          button.href = '#'+chapter.id;
          const title = chapter.querySelector('h2 span:last-child').textContent;
          button.textContent = back ? '← '+title : title+' →';
        } else button.removeAttribute('href');
      }
    }
  }

  function navigate() {
    search.value = '';
    show();
    const target = document.getElementById(location.hash.slice(1));
    if (target?.classList.contains('rule')) {
      target.scrollIntoView({block:'start'});
    } else if (target) {
      q('.book-tools').scrollIntoView({block:'start'});
    }
  }
  search.addEventListener('input',show);
  for (const button of [clear, q('.reset')]) button.addEventListener('click', () => {
    search.value = '';
    show();
    search.focus();
  });
  jump.addEventListener('change', () => {
    if (location.hash === jump.value) navigate();
    else location.hash = jump.value;
  });
  // A repeated click on the current section must also clear the active filter.
  document.addEventListener('click', event => {
    const a = event.target.closest('a[href]');
    if (a && a.origin === location.origin && a.pathname === location.pathname &&
        a.hash && a.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      navigate();
    }
  });
  window.addEventListener('hashchange', navigate);
  if (location.hash) navigate();
  else show();
})();
