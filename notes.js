(() => {
  const card = document.createElement('section');
  card.className = 'card';
  (document.querySelector('main') || document.body).appendChild(card);

  const add = (tag, text, parent = card) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };

  function show() {
    card.textContent = '';
    add('h2', 'Keep Notes');
    add('p', 'Select your Keep .json files:');
    const input = add('input', '');
    input.type = 'file';
    input.accept = '.json';
    input.multiple = true;
    input.onchange = async () => {
      const notes = [];
      for (const file of input.files) {
        try {
          const n = JSON.parse(await file.text());
          if (n.isTrashed || n.isArchived) continue;
          const text = n.textContent || (n.listContent || [])
            .map(i => (i.isChecked ? '☑ ' : '☐ ') + i.text).join('\n');
          if (!n.title && !text) continue;
          notes.push({ title: n.title || '', text, pinned: !!n.isPinned,
            time: n.userEditedTimestampUsec || 0 });
        } catch (e) { /* skip files that aren't notes */ }
      }
      if (!notes.length) return alert('No notes found in those files.');
      notes.sort((a, b) => b.pinned - a.pinned || b.time - a.time);
      try {
        localStorage.setItem('keepNotes', JSON.stringify(notes.slice(0, 100)));
      } catch (e) {
        return alert('Notes are too large to save.');
      }
      show();
    };

    const saved = JSON.parse(localStorage.getItem('keepNotes') || '[]');
    saved.slice(0, 5).forEach(n => {
      add('h3', n.title || 'Untitled');
      add('p', n.text).style.whiteSpace = 'pre-wrap';
    });
  }

  show();
})();
