/*
 * App de demostración, sin framework ni compilación.
 * Tiene su propia base de datos y funciona igual aunque el hub no exista:
 * la única relación con él es publish(), que se llama DESPUÉS de guardar.
 */
(async () => {
  const hub = window.PersonalHubClient;
  const $ = (id) => document.getElementById(id);
  const profiles = await (await fetch('seed.json')).json();
  const requested = new URLSearchParams(location.search).get('app');
  const appId = Object.hasOwn(profiles, requested) ? requested : 'demo-dojo';
  const profile = profiles[appId];
  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // --- Base propia ---
  const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const opening = indexedDB.open(`DemoApp-${appId}`, 1);
  opening.onupgradeneeded = () => {
    const sessions = opening.result.createObjectStore('sessions', { keyPath: 'id' });
    opening.result.createObjectStore('config');
    profile.history.forEach((h, i) => sessions.add({ id: `ejemplo-${i}`, date: day(h.daysAgo), description: h.description }));
  };
  const db = await wait(opening);
  const store = (name, mode = 'readwrite') => db.transaction(name, mode).objectStore(name);
  const sessions = async () => (await wait(store('sessions', 'readonly').getAll())).sort((a, b) => b.date.localeCompare(a.date));

  // --- Integración con el hub ---
  const toEvent = (s) => ({ id: s.id, date: s.date, description: s.description, category: profile.category });
  async function publish() {
    if (!$('share').checked) return;
    const all = await sessions();
    const xp = all.length * 25;
    const recent = all.filter((s) => s.date >= day(6) && s.date <= day()).length;
    const result = await hub.publishHubSummary({
      appId,
      appName: profile.name,
      appDescription: profile.description,
      appUrl: `${location.origin}${location.pathname}?app=${appId}`,
      icon: profile.icon,
      color: profile.color,
      lastActivity: all[0]?.date,
      ...(profile.gamified ? { xp, level: 1 + Math.floor(xp / 100) } : {}),
      progress: Math.min(100, Math.round((recent / 4) * 100)),
      stats: { 'Sesiones totales': all.length },
      goals: [{ id: 'semana', name: 'Sesiones en 7 días', current: recent, target: 4, unit: 'sesiones', completed: recent >= 4 }],
      recentEvents: all.slice(0, 100).map(toEvent),
    });
    $('status').textContent = result.ok ? 'Resumen publicado en el hub.' : `No se pudo publicar: ${result.message}`;
  }

  async function exportData() {
    const date = new Date().toISOString();
    const json = JSON.stringify({ app: appId, formatVersion: 1, exportedAt: date, sessions: await sessions() }, null, 2);
    const fileName = `${appId}-${day()}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    $('request').hidden = true;
    if ($('share').checked) await hub.publishHubBackup(appId, { id: date, date, format: `${appId}-json`, formatVersion: '1', fileName, sizeBytes: json.length });
  }

  // --- Interfaz ---
  function resetForm() {
    $('id').value = '';
    $('date').value = day();
    $('save').textContent = 'Registrar';
    $('cancel').hidden = true;
  }
  async function render() {
    const all = await sessions();
    $('summary').textContent = `${all.length} registros${profile.gamified ? `, nivel ${1 + Math.floor((all.length * 25) / 100)}` : ''}`;
    $('list').replaceChildren(...all.map((s) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = s.description;
      const small = document.createElement('small');
      small.textContent = s.date;
      text.append(small);
      const actions = document.createElement('span');
      const button = (label, onClick) => {
        const b = document.createElement('button');
        b.className = 'plain';
        b.textContent = label;
        b.onclick = onClick;
        actions.append(b, ' ');
      };
      button('Editar', () => {
        $('id').value = s.id;
        $('what').value = s.description;
        $('date').value = s.date;
        $('save').textContent = 'Guardar cambios';
        $('cancel').hidden = false;
        $('date').focus();
      });
      button('Eliminar', async () => {
        if (!confirm('¿Eliminar este registro?')) return;
        await wait(store('sessions').delete(s.id));
        if ($('share').checked) await hub.removeHubEvent(appId, s.id);
        await render();
        await publish();
      });
      li.append(text, actions);
      return li;
    }));
  }

  document.title = $('name').textContent = profile.name;
  $('description').textContent = profile.description;
  $('what').append(...profile.options.map((o) => new Option(o)));
  $('share').checked = (await wait(store('config', 'readonly').get('share'))) ?? true;
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    await wait(store('sessions').put({ id: $('id').value || crypto.randomUUID(), date: $('date').value, description: $('what').value }));
    resetForm();
    await render();
    await publish();
  };
  $('cancel').onclick = resetForm;
  $('share').onchange = async () => {
    await wait(store('config').put($('share').checked, 'share'));
    if ($('share').checked) return publish();
    await hub.removeHubSummary(appId, { events: true });
    $('status').textContent = 'Ya no se comparte nada con el hub. Tus registros siguen acá.';
  };
  $('export').onclick = $('request-yes').onclick = exportData;
  $('request-no').onclick = () => { $('request').hidden = true; };
  hub.onHubBackupRequest(appId, () => { $('request').hidden = false; });

  resetForm();
  await render();
  await publish();
})();
