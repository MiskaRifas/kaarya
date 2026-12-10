// Shared by all pages: header/nav, language, history, service card.
const L = () => localStorage.getItem('lang') || 'en';
const NAV = {
  en: ['Home', 'Explain a document', 'Find a service', 'Talk to Kaarya', 'My documents', 'Settings'],
  si: ['මුල් පිටුව', 'ලේඛනයක් පැහැදිලි කරන්න', 'සේවාවක් සොයන්න', 'Kaarya සමඟ කතා කරන්න', 'මගේ ලේඛන', 'සැකසුම්'],
  ta: ['முகப்பு', 'ஆவணத்தை விளக்கு', 'சேவையைத் தேடு', 'Kaarya-உடன் பேசுங்கள்', 'என் ஆவணங்கள்', 'அமைப்புகள்']
};
const PAGES = [['/', 'home'], ['/app.html', 'app'], ['/services.html', 'services'], ['/talk.html', 'talk'], ['/documents.html', 'docs'], ['/settings.html', 'settings']];
const tx = (o, l) => (o && (o[l] || o.en)) || '';   // falls back to English if a translation is missing
const DRAFT = { en: 'Draft information: not yet verified with the office. Please confirm before you go.', si: 'කෙටුම්පත් තොරතුරු: කාර්යාලය සමඟ තවම තහවුරු කර නැත. යාමට පෙර තහවුරු කරගන්න.', ta: 'வரைவுத் தகவல்: அலுவலகத்துடன் இன்னும் உறுதிப்படுத்தப்படவில்லை. செல்லும் முன் உறுதிப்படுத்தவும்.' };
const FORMBTN = { en: 'Help me fill the form', si: 'පෝරමය පුරවන්න උදව් වන්න', ta: 'படிவம் நிரப்ப உதவி' };
const prefs = () => ({ size: 'normal', contrast: false, rate: 1, ...JSON.parse(localStorage.getItem('prefs') || '{}') });
function applyPrefs() {
  const p = prefs();
  document.documentElement.style.fontSize = { normal: '16px', large: '19px', xl: '22px' }[p.size] || '16px';
  document.body.classList.toggle('hc', !!p.contrast);
}

function drawHeader(active, onLang) {
  const l = L(), hdr = document.getElementById('hdr');
  hdr.innerHTML = `<a href="/" class="brand">Kaarya</a><nav>${PAGES.map((p, i) =>
    `<a href="${p[0]}" class="${p[1] === active ? 'cur' : ''}">${NAV[l][i]}</a>`).join('')}</nav><span class="row" id="langs"></span>`;
  for (const k in NAMES) {
    const b = document.createElement('button'); b.textContent = NAMES[k];
    if (k === l) b.className = 'on';
    b.onclick = () => { localStorage.setItem('lang', k); onLang(k); };
    hdr.querySelector('#langs').append(b);
  }
}
const getChk = () => JSON.parse(localStorage.getItem('chk') || '{}');
function saveHist(s) {
  const h = JSON.parse(localStorage.getItem('hist') || '[]').filter(x => x.id !== s.id);
  h.unshift({ id: s.id, date: new Date().toISOString().slice(0, 10) });
  localStorage.setItem('hist', JSON.stringify(h.slice(0, 20)));
}
function serviceHTML(s, l) {
  const t = T[l], c = getChk(), done = s.docs.filter(d => c[d.id]).length, left = s.docs.length - done, o = s.office;
  return `<div class="card"><h2>${tx(s.name,l)}</h2>${s.verified ? '' : `<p class="warn">${DRAFT[l]}</p>`}${s.form ? `<a class="btn p" href="/form.html?id=${s.id}">${FORMBTN[l]}</a>` : ''}</div>
  <div class="card"><h3>${t.stepsH}</h3><ol>${s.steps.map(x => `<li>${tx(x,l)}</li>`).join('')}</ol></div>
  <div class="card"><h3>${t.docsH}</h3>${s.docs.map(d => `<label class="doc ${c[d.id] ? 'done' : ''}"><input type="checkbox" data-id="${d.id}" ${c[d.id] ? 'checked' : ''}><span>${tx(d,l)}</span></label>`).join('')}</div>
  <div class="note card">✓ ${t.ready}: ${done}/${s.docs.length}</div>${left ? `<div class="warn card">⏱ ${t.need}: ${left} ${t.items}</div>` : ''}
  <div class="bad card">⚠ ${tx(s.warning,l)}</div>
  <div class="card"><h3>${t.whereH}</h3><b>${o.name}</b><br>${o.address ? o.address + '<br>' : ''}${o.hours || t.hours}<br><br><b>${t.fee}:</b> ${tx(s.fee,l)}<br><a href="${s.source}" target="_blank" rel="noopener">${t.src}</a></div>
  <p class="warn">${t.disc}</p>`;
}
function bindChecks(root, again) {
  root.querySelectorAll('input[data-id]').forEach(i => i.onchange = () => {
    const c = getChk(); c[i.dataset.id] = i.checked; localStorage.setItem('chk', JSON.stringify(c)); again();
  });
}

applyPrefs();
