/* Geography Atlas extras, shared by every page.
 *   1. Phone layout: full titles, no overlapping buttons, whole model in view.
 *   2. Links to a single model, e.g. settlement_geography_3d_maps.html#225
 *   3. Quiz answers and the last model opened are remembered in this browser.
 * Load after the page's own script:  <script src="atlas-extras.js" defer></script>
 */
(function () {
  'use strict';
  const KEY = 'geo-atlas:';
  const read = k => { try { return JSON.parse(localStorage.getItem(KEY + k)) || {}; } catch (e) { return {}; } };
  const write = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
  const file = location.pathname.split('/').pop() || 'index.html';

  if (document.querySelector('.card[href$="_3d_maps.html"]')) return homePage();
  const page = subjectPage();
  if (page) run(page);

  /* ---------- home page: quiz progress and a Continue button ---------- */
  function homePage() {
    const paint = () => {
      document.querySelectorAll('.atlas-extra').forEach(n => n.remove());
      let latest = null;
      document.querySelectorAll('.card').forEach(card => {
        const href = card.getAttribute('href');
        const s = read(href);
        const picks = Object.values(s.answers || {});
        if (picks.length) {
          const line = document.createElement('p');
          line.className = 'atlas-extra';
          line.style.cssText = 'font-weight:600;color:var(--brown)';
          line.textContent = `Quiz: ${picks.length}/${s.total} answered · ${picks.filter(p => p[1]).length} correct`;
          card.querySelector('.count').before(line);
        }
        if (s.last && (!latest || s.at > latest.at)) latest = Object.assign({ href }, s);
      });
      if (latest) {
        const a = document.createElement('a');
        a.className = 'btn atlas-extra';
        a.href = latest.href + '#' + latest.last;
        a.textContent = `Continue: ${latest.title} →`;
        document.querySelector('.hero .row').append(a);
      }
    };
    paint();
    window.addEventListener('pageshow', e => { if (e.persisted) paint(); });
  }

  /* ---------- the two page templates, behind one small interface ---------- */
  function subjectPage() {
    if (window.disasterAtlas) {
      const d = window.disasterAtlas;
      return {
        camera: d.camera, topics: d.MODELS, answers: () => d.state.mcqAnswers,
        questions: d.MODELS.flatMap(m => m.mcqs).map(q => ({ id: q.q, options: q.opts, right: q.ans })),
        setAnswer: (id, i) => { d.state.mcqAnswers[id] = i; },
        current: () => d.state.modelIdx, open: d.loadModel, onOpen: cb => { d.onOpen = cb; }
      };
    }
    if (typeof TOPICS === 'undefined' || typeof MCQ_BANK === 'undefined') return null;
    return {
      camera, topics: TOPICS, answers: () => mcqAnswers,
      questions: MCQ_BANK.map(q => ({ id: q.id, options: q.options, right: q.ans })),
      setAnswer: (id, i) => { mcqAnswers[id] = i; },
      current: () => currentTopicIdx, open: i => selectTopic(i),
      onOpen: cb => { const base = selectTopic; selectTopic = function (i) { base(i); cb(); }; }
    };
  }

  function run(page) {
    phoneLayout(page.camera);
    const number = t => String(t.num || t.id);
    const byId = new Map(page.questions.map(q => [q.id, q]));
    const saved = read(file);

    // Options are shuffled on each visit, so answers are stored as text, not position.
    for (const [id, [text]] of Object.entries(saved.answers || {})) {
      const q = byId.get(id);
      const i = q ? q.options.indexOf(text) : -1;
      if (i >= 0) page.setAnswer(id, i);
    }
    const save = extra => {
      const answers = {};
      for (const [id, i] of Object.entries(page.answers())) {
        const q = byId.get(id);
        if (q) answers[id] = [q.options[i], i === q.right ? 1 : 0];
      }
      write(file, Object.assign(read(file), { answers, total: page.questions.length }, extra));
    };
    const modal = document.getElementById('mcq-modal');
    if (modal) modal.addEventListener('click', () => save());

    const fromHash = () => {
      const want = parseInt(location.hash.slice(1), 10);
      const i = page.topics.findIndex(t => parseInt(number(t), 10) === want);
      if (i >= 0 && i !== page.current()) page.open(i);
      return i >= 0;
    };
    const remember = () => {
      const t = page.topics[page.current()];
      try { history.replaceState(null, '', '#' + number(t)); } catch (e) { /* some file:// viewers */ }
      save({ last: number(t), title: t.title, at: Date.now() });
    };
    // Some pages open their first model on "load", so wait for that before using the link.
    const start = () => setTimeout(() => {
      page.onOpen(remember);
      if (fromHash()) remember();
      window.addEventListener('hashchange', fromHash);
    });
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
  }

  function phoneLayout(camera) {
    const css = document.createElement('style');
    css.textContent = `
@media (max-width: 767px) {
  body header { flex-wrap: wrap !important; height: auto !important; padding: .5rem .65rem !important; row-gap: .45rem !important; }
  body header > div:first-child { width: 100%; flex: 1 0 100% !important; }
  body header > div:last-child { width: 100%; max-width: 100% !important; overflow-x: auto; scrollbar-width: none; }
  body header #topic-title { max-width: none !important; font-size: .95rem !important; white-space: normal; }
  body header .model-title { white-space: normal; }
  body header .topbar-right .btn-text { display: inline !important; }
  body #subtype-bar { right: 9.25rem !important; }
}`;
    document.head.append(css);
    // Models are framed for a wide screen. On a narrow one, zoom out to keep the same width in view.
    const FULL = 1.15;
    const base = camera.updateProjectionMatrix;
    camera.updateProjectionMatrix = function () {
      this.zoom = Math.min(1, this.aspect / FULL);
      base.call(this);
    };
    camera.updateProjectionMatrix();
    window.dispatchEvent(new Event('resize')); // header height changed
  }
})();
