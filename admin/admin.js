const URL_ = 'https://oaqxvtlakebsohgoyisi.supabase.co'
// Publishable key: safe to expose. Writing is limited to the admin by database rules.
const KEY = 'sb_publishable_1En3C7zx2DhpfxBZ6kAaTg_17gcgkdt'

const TABS = {
  gallery: ['Selected works', [['image','Photo','image'],['title','Title'],['year','Year (optional)'],['description','Story','textarea']]],
  clients: ['Happy clients', [['image','Photo','image'],['type','Uri (hal. Couple Portrait)'],['label','Label (hal. Happy Client)']]],
  artworks: ['For sale', [['image','Photo','image'],['title','Title'],['dimensions','Size'],['price','Price','price'],['forSale','Available for sale','check'],['badge','Badge (optional)'],['description','Story','textarea']]],
  portraits: ['Prices', [['title','Title'],['size','Size'],['type','Details'],['price','Regular price','price'],['image','Photo (optional)','image'],['badge','Badge (optional)'],['featured','Ipakita sa Best sellers','check']]],
  media: ['TV and radio', [['year','Year'],['show','Show'],['host','Host (optional)'],['type','Type',['tv','radio','youtube','collab']],['note','Note (optional)']]],
  testimonials: ['Reviews', [['name','Client name'],['text','Sinabi ng client','textarea'],['rating','Stars (1-5)','number'],['commission','Anong portrait (optional)'],['location','Lugar (optional)']]],
  settings: ['Promo and info', [['promoOff','Promo discount (pesos, 0 kung wala)','number'],['promoEnds','Promo hanggang','date'],['heroImage','Main photo','image'],['heroHeading','Headline'],['heroText','Intro text','textarea'],['productionTime','Production time'],['deliveryNote','Delivery note'],['phone','Phone'],['email','Email'],['address','Address'],['hours','Hours']]],
}

const $ = id => document.getElementById(id)
let session = JSON.parse(localStorage.getItem('pz-session') || 'null')
let content = {}, tab = 'gallery', dirty = new Set()

const say = t => { $('msg').textContent = t }
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }

async function call(path, options = {}) {
  const headers = { apikey: KEY, ...options.headers }
  if (session) headers.Authorization = 'Bearer ' + session.access_token
  const res = await fetch(URL_ + path, { ...options, headers, cache: 'no-store' })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.msg || body.error_description || body.message || 'Error ' + res.status)
  return body
}

function keep(s) {
  session = s && { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Date.now() + s.expires_in * 1000 }
  session ? localStorage.setItem('pz-session', JSON.stringify(session)) : localStorage.removeItem('pz-session')
}

async function fresh() {
  if (!session || Date.now() < session.expires_at - 60000) return
  const token = session.refresh_token
  session = null
  try { keep(await call('/auth/v1/token?grant_type=refresh_token', json({ refresh_token: token }))) }
  catch (e) { keep(null); showLogin(); throw new Error('Mag-log in ulit.') }
}

const json = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function upload(file) {
  await fresh()
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) })
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))
  const name = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
  await call('/storage/v1/object/media/' + name, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob })
  return URL_ + '/storage/v1/object/public/media/' + name
}

const changed = () => { dirty.add(tab); say('May hindi pa naka-save.') }

function field(item, [key, label, kind]) {
  const value = item[key] ?? ''
  const set = v => { item[key] = v; changed() }
  let input
  if (kind === 'image') {
    const img = el('img', { src: value, alt: '', hidden: !value })
    input = el('input', { type: 'file', accept: 'image/*', onchange: async () => {
      if (!input.files[0]) return
      say('Nag-a-upload…')
      try { const url = await upload(input.files[0]); set(url); img.src = url; img.hidden = false; say('Na-upload. Pindutin ang Save.') }
      catch (e) { say('Hindi na-upload: ' + e.message) }
    } })
    return el('div', {}, el('label', {}, label, input), img)
  }
  if (kind === 'check') {
    input = el('input', { type: 'checkbox', checked: !!value, onchange: () => set(input.checked) })
    return el('label', {}, input, ' ' + label)
  }
  if (Array.isArray(kind)) {
    input = el('select', {}, ...kind.map(o => el('option', { value: o, textContent: o })))
    if (!value) item[key] = kind[0]
  } else input = el(kind === 'textarea' ? 'textarea' : 'input')
  if (kind === 'number' || kind === 'date') input.type = kind
  input.value = item[key] ?? ''
  input.oninput = () => set(kind === 'number' && key === 'rating' ? Number(input.value) : input.value)
  if (kind === 'price') input.onchange = () => {
    const digits = input.value.replace(/[₱,\s]/g, '')
    if (/^\d+$/.test(digits)) { input.value = '₱' + Number(digits).toLocaleString('en-US'); set(input.value) }
  }
  return el('label', {}, label, input)
}

function render() {
  $('tabs').replaceChildren(...Object.entries(TABS).map(([k, [name]]) =>
    el('button', { type: 'button', textContent: name, ariaCurrent: String(k === tab), onclick: () => { tab = k; render() } })))
  const fields = TABS[tab][1], data = content[tab]
  if (tab === 'settings') return $('editor').replaceChildren(el('div', { className: 'card' }, ...fields.map(f => field(data, f))))
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= data.length) return; [data[i], data[j]] = [data[j], data[i]]; changed(); render() }
  const add = top => { const item = {}; fields.forEach(([k, , kind]) => { item[k] = kind === 'check' ? true : kind === 'number' ? 5 : '' }); top ? data.unshift(item) : data.push(item); changed(); render() }
  $('editor').replaceChildren(
    el('div', { className: 'row' }, el('button', { type: 'button', textContent: '+ Add sa taas', onclick: () => add(true) })),
    ...data.map((item, i) => el('div', { className: 'card' }, ...fields.map(f => field(item, f)),
      el('div', { className: 'row' },
        el('button', { type: 'button', textContent: '↑ Akyat', onclick: () => move(i, -1) }),
        el('button', { type: 'button', textContent: '↓ Baba', onclick: () => move(i, 1) }),
        el('button', { type: 'button', textContent: 'Alisin', onclick: () => { if (confirm('Alisin ito?')) { data.splice(i, 1); changed(); render() } } })))),
    el('div', { className: 'row' }, el('button', { type: 'button', textContent: '+ Add sa baba', onclick: () => add(false) })))
}

function showLogin() { $('login').hidden = false; $('app').hidden = true; $('bar').hidden = true }

async function open_() {
  await fresh()
  const defaults = await (await fetch('/admin/defaults.json', { cache: 'no-store' })).json()
  const rows = await call('/rest/v1/site_content?select=section,data')
  content = defaults
  for (const r of rows) content[r.section] = r.section === 'settings' ? { ...defaults.settings, ...r.data } : r.data
  $('login').hidden = true; $('app').hidden = false; $('bar').hidden = false
  say(''); render()
}

$('login').onsubmit = async e => {
  e.preventDefault(); say('Sandali…'); session = null
  try { keep(await call('/auth/v1/token?grant_type=password', json({ email: $('email').value.trim(), password: $('password').value }))); $('password').value = ''; await open_() }
  catch (err) { say('Hindi naka-log in: ' + err.message) }
}

$('signup').onclick = async () => {
  if (!$('login').reportValidity()) return
  say('Sandali…'); session = null
  try { await call('/auth/v1/signup', json({ email: $('email').value.trim(), password: $('password').value })); say('Tingnan ang email mo at i-click ang confirm link, tapos bumalik dito at mag-log in.') }
  catch (err) { say('Hindi nagawa: ' + err.message) }
}

$('save').onclick = async () => {
  if (!dirty.size) return say('Walang binago.')
  $('save').disabled = true; say('Sine-save…')
  try {
    await fresh()
    const rows = [...dirty].map(section => ({ section, data: content[section], updated_at: new Date().toISOString() }))
    await call('/rest/v1/site_content?on_conflict=section', { method: 'POST', headers: { 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(rows) })
    dirty.clear(); say('Saved. I-refresh ang website para makita.')
  } catch (e) { say('Hindi na-save: ' + e.message) }
  $('save').disabled = false
}

$('logout').onclick = () => { if (dirty.size && !confirm('May hindi naka-save. Log out pa rin?')) return; keep(null); dirty.clear(); say(''); showLogin() }
addEventListener('beforeunload', e => { if (dirty.size) e.preventDefault() })
if (session) open_().catch(e => { say(e.message); showLogin() })
