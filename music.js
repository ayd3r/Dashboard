(() => {
  const card = document.createElement('section');
  card.className = 'card';
  (document.querySelector('main') || document.body).appendChild(card);

  const add = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    card.appendChild(el);
    return el;
  };

  async function get(path) {
    const r = await fetch('https://api.listenbrainz.org/1/' + path);
    if (r.status === 204) return null; // stats not calculated yet
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).payload;
  }

  function list(title, items) {
    add('h3', title);
    if (!items.length) return add('p', 'Nothing yet. Check back later.');
    const ul = add('ul', '');
    items.forEach(t => {
      const li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    });
  }

  async function show() {
    card.textContent = '';
    add('h2', 'Music');
    const user = localStorage.getItem('lbUser');
    add('button', user ? 'Change username' : 'Set ListenBrainz username').onclick = () => {
      const name = prompt('ListenBrainz username', user || '');
      if (name !== null) {
        localStorage.setItem('lbUser', name.trim());
        show();
      }
    };
    if (!user) return;
    const u = encodeURIComponent(user);
    try {
      const recent = await get(`user/${u}/listens?count=5`);
      list('Recently played', (recent?.listens || []).map(l =>
        `${l.track_metadata.track_name} by ${l.track_metadata.artist_name}`));
      const top = await get(`stats/user/${u}/artists?range=month&count=5`);
      list('Top artists (month)', (top?.artists || []).map(a =>
        `${a.artist_name} (${a.listen_count})`));
    } catch (e) {
      add('p', 'Could not load music. Check the username.');
    }
  }

  show();
})();
