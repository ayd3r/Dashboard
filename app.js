const $ = id => document.getElementById(id);
const load = (k, d) => JSON.parse(localStorage.getItem('dash_' + k)) ?? d;
const save = (k, v) => localStorage.setItem('dash_' + k, JSON.stringify(v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const row = (a, b = '') => `<div class="row"><span>${a}</span><span>${b}</span></div>`;
const when = d => new Date(d).toLocaleString([], {weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
const day = d => new Date(d).toLocaleDateString([], {weekday:'short', month:'short', day:'numeric', timeZone:'UTC'});
const get = async (url, opts) => {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(r.status);
  return r.json();
};

// Lists with delete buttons
function list(key, el, draw) {
  const items = load(key, []);
  $(el).innerHTML = items.map((x, i) =>
    row(draw(x), `<button data-key="${key}" data-i="${i}">✕</button>`)).join('');
}
function renderLocal() {
  list('money', 'money', x => `${esc(x.name)}: $${x.amount.toLocaleString()} <small>(${esc(x.date)})</small>`);
  const total = load('money', []).reduce((s, x) => s + x.amount, 0);
  $('money').innerHTML += row('<b>Total</b>', `<b>$${total.toLocaleString()}</b>`);
  list('contacts', 'contacts', x => `<a href="tel:${esc(x.phone)}">${esc(x.name)}: ${esc(x.phone)}</a>`);
  list('notes', 'notes', x => `<b>${esc(x.title)}</b><br>${esc(x.text).replace(/\n/g, '<br>')}`);
  const today = new Date().toDateString();
  const food = load('food', []);
  $('food').innerHTML = food.map((x, i) => x.day !== today ? '' :
    row(esc(x.name), `${x.cal} cal <button data-key="food" data-i="${i}">✕</button>`)).join('')
    + row('<b>Total</b>', food.filter(x => x.day === today).reduce((s, x) => s + x.cal, 0) + ' cal');
}
document.addEventListener('click', e => {
  const {key, i} = e.target.dataset;
  if (!key) return;
  const items = load(key, []);
  items.splice(+i, 1);
  save(key, items);
  renderLocal();
});
const add = (key, item) => { save(key, [...load(key, []), item]); renderLocal(); };

// Finances and contacts
$('addMoney').onclick = () => {
  const name = prompt('Account (e.g. Schwab investments, Voya 401k, HVFCU checking)');
  if (!name) return;
  const amount = Number((prompt('Balance') || '').replace(/[$,]/g, ''));
  if (!Number.isFinite(amount)) return;
  const others = load('money', []).filter(x => x.name !== name);
  save('money', [...others, {name, amount, date: new Date().toLocaleDateString()}]);
  renderLocal();
};
$('addContact').onclick = () => {
  const name = prompt('Name'), phone = name && prompt('Phone number');
  if (phone) add('contacts', {name, phone});
};

// Keep import
$('keep').onchange = async e => {
  const notes = [];
  for (const f of e.target.files) {
    try {
      const n = JSON.parse(await f.text());
      if (n.isTrashed || n.isArchived) continue;
      const text = n.textContent || (n.listContent || []).map(x => (x.isChecked ? '☑ ' : '☐ ') + x.text).join('\n');
      if (n.title || text) notes.push({title: n.title || '', text});
    } catch { /* skip unreadable files */ }
  }
  save('notes', notes);
  renderLocal();
};

// Food
const addFood = (name, cal) => add('food', {name, cal: Math.round(cal) || 0, day: new Date().toDateString()});
$('addFood').onclick = () => {
  const name = prompt('Food');
  if (name) addFood(name, Number(prompt('Calories')));
};
async function lookup(code) {
  try {
    const d = await get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`);
    const n = d.product.nutriments;
    const perServing = n['energy-kcal_serving'];
    const per100 = n['energy-kcal_100g'];
    if (perServing == null && per100 == null) throw new Error('no calories');
    const amount = Number(prompt(perServing != null ? 'How many servings?' : 'How many grams?', perServing != null ? 1 : 100));
    if (amount) addFood(d.product.product_name || code, perServing != null ? perServing * amount : per100 * amount / 100);
  } catch { alert('Not found. Please add it manually.'); }
}
$('code').onclick = () => { const c = prompt('Barcode number'); if (c) lookup(c.trim()); };
$('scan').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!('BarcodeDetector' in window)) return alert('Scanning is not supported here. Type the barcode instead.');
  const found = await new BarcodeDetector().detect(await createImageBitmap(file));
  found.length ? lookup(found[0].rawValue) : alert('No barcode detected. Try a closer photo.');
};

// Project ideas
const starters = ['Organize and back up your photos', 'Build a monthly budget tracker', 'Plan a Penn State game day trip',
  'Create a weekly meal prep plan', 'Declutter one room', 'Make a family birthday calendar'];
let ideaNum = new Date().getDate();
const showIdea = () => {
  const all = [...load('ideas', []), ...starters];
  $('idea').textContent = all[ideaNum % all.length];
};
$('nextIdea').onclick = () => { ideaNum++; showIdea(); };
$('addIdea').onclick = () => {
  const i = prompt('Project idea');
  if (i) { add('ideas', i); ideaNum = load('ideas', []).length - 1; showIdea(); }
};

// Sports (ESPN's unofficial feed)
const teams = [
  ['Eagles', 'football/nfl', 'phi'], ['Phillies', 'baseball/mlb', 'phi'],
  ['76ers', 'basketball/nba', 'phi'], ['Flyers', 'hockey/nhl', 'phi'],
  ['Union', 'soccer/usa.1', '10739'], ['PSU Football', 'football/college-football', '213'],
  ['PSU Men\'s Hoops', 'basketball/mens-college-basketball', '213']
];
async function sports() {
  const results = await Promise.all(teams.map(async ([name, league, id]) => {
    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${league}/teams/${id}/schedule`;
      const d = await get(url + (league.startsWith('soccer') ? '?fixture=true' : ''));
      const games = (d.events || []).filter(g => new Date(g.date) > Date.now())
        .sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 2);
      return games.length
        ? games.map(g => row(`<b>${esc(name)}</b> ${esc(g.shortName)}`, when(g.date))).join('')
        : row(esc(name), 'None listed');
    } catch { return row(esc(name), 'Unavailable'); }
  }));
  $('sports').innerHTML = results.join('');
}

// Last.fm
async function music() {
  const {user, key} = load('settings', {});
  if (!user || !key) return;
  try {
    const d = await get('https://ws.audioscrobbler.com/2.0/?method=user.gettopartists&period=1month&limit=10&format=json'
      + `&user=${encodeURIComponent(user)}&api_key=${encodeURIComponent(key)}`);
    $('music').innerHTML = d.topartists.artist.map(a => row(esc(a.name), a.playcount + ' plays')).join('') || 'No plays yet';
  } catch { $('music').textContent = 'Could not load. Check Settings.'; }
}

// Google Calendar and Tasks
async function google_data(token) {
  const opts = {headers: {Authorization: 'Bearer ' + token}};
  try {
    const d = await get('https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=10&timeMin=' + new Date().toISOString(), opts);
    $('calendar').innerHTML = d.items.map(e => row(esc(e.summary),
      e.start.dateTime ? when(e.start.dateTime) : day(e.start.date))).join('') || 'Nothing upcoming';
  } catch { $('calendar').textContent = 'Could not load calendar'; }
  try {
    const base = 'https://tasks.googleapis.com/tasks/v1/';
    const lists = await get(base + 'users/@me/lists', opts);
    const all = await Promise.all(lists.items.map(l => get(`${base}lists/${l.id}/tasks?showCompleted=false&maxResults=100`, opts)));
    $('tasks').innerHTML = all.flatMap(x => x.items || []).map(t =>
      row(esc(t.title), t.due ? day(t.due) : '')).join('') || 'All done';
  } catch { $('tasks').textContent = 'Could not load tasks'; }
}
$('google').onclick = () => {
  const {client} = load('settings', {});
  if (!client) return alert('Add your Google Client ID in Settings first.');
  google.accounts.oauth2.initTokenClient({
    client_id: client,
    scope: 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks.readonly',
    callback: r => r.access_token && google_data(r.access_token)
  }).requestAccessToken();
};

// Settings, backup, restore
$('settings').onclick = () => {
  const s = load('settings', {});
  for (const [k, label] of [['client', 'Google Client ID'], ['user', 'Last.fm username'], ['key', 'Last.fm API key']]) {
    const v = prompt(label, s[k] || '');
    if (v !== null) s[k] = v.trim();
  }
  save('settings', s);
  music();
};
const keys = ['money', 'contacts', 'notes', 'food', 'ideas', 'settings'];
$('backup').onclick = () => {
  const data = Object.fromEntries(keys.map(k => [k, load(k, k === 'settings' ? {} : [])]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type: 'application/json'}));
  a.download = 'dashboard-backup.json';
  a.click();
};
$('restore').onchange = async e => {
  const data = JSON.parse(await e.target.files[0].text());
  keys.forEach(k => data[k] && save(k, data[k]));
  location.reload();
};

renderLocal(); showIdea(); sports(); music();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');