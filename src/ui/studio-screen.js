// Reel Studio screen: pick a match, a format and length, review the auto-picked highlights,
// edit the title and end-card texts, preview, record, check and save the video.
import { REEL_FORMATS, REEL_LENGTHS, ReelRecorder, defaultTexts, planClips, videoMime, probeVideo } from '../reel/studio.js';
import { h, toast, chips, field, fmtTime, saveFile } from './dom.js';
import { store } from '../game/store.js';

export function studioScreen(app, result) {
  app.endSession(); app.mode = 'menu';
  if (!result) {
    app.startAttract();
    app.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => app.home() }, '← Back'), h('h2', {}, 'Reel Studio')),
      h('div', { class: 'panel' }, h('p', {}, 'Reels are cut from a match you played or watched. Run a match first, then open Reel Studio from its results.'),
        h('div', { class: 'row' }, h('button', { class: 'btn hot', onclick: () => app.quickBattle() }, 'Watch a quick battle'), h('button', { class: 'btn', onclick: () => app.setupScreen() }, 'Battle setup')))));
    return;
  }
  const st = app.studio && app.studio.result === result ? app.studio : (app.studio = {
    result, format: '9:16', length: 30, fps: 30, scale: 1, texts: { ...defaultTexts(result) }, watermark: app.settings.watermark || '', picked: null, video: null,
  });
  const all = result.highlights.slice().sort((a, b) => a.t0 - b.t0);
  const titleDur = 2.4, endDur = 3.2;
  const autoPick = () => { const plan = planClips(result, st.length, { titleDur, endDur }); st.picked = new Set(plan.clips.map((c) => all.findIndex((x) => x.t0 === c.t0 && x.t1 === c.t1)).filter((i) => i >= 0)); st.fallback = plan.clips.length && !st.picked.size ? plan.clips : null; };
  if (!st.picked) autoPick();
  const clips = () => (st.fallback || all.filter((x, i) => st.picked.has(i)));
  const clipSecs = () => clips().reduce((a, c) => a + (c.t1 - c.t0), 0);
  const fightSecs = () => st.length - titleDur - endDur;
  const mime = videoMime();
  const rerender = () => studioScreen(app, result);

  const preview = h('div', { class: 'preview' });
  const progress = h('b'); const status = h('p', { class: 'sub', role: 'status' });
  const s = result.summary;
  const names = app.teamNames(s);

  const showVideo = () => {
    preview.replaceChildren();
    if (!st.video) { preview.append(h('p', { class: 'sub', style: { padding: '24px', textAlign: 'center' } }, 'Preview or record to see the reel here.')); return; }
    const v = h('video', { controls: true, playsinline: true, src: st.video.url });
    preview.append(v);
  };

  const run = async (record) => {
    if (app.recorder) return;
    const list = clips();
    if (!list.length) { toast('Pick at least one highlight.'); return; }
    await app.audio.start();
    app.audio.setMusic(true, 1);
    const rec = new ReelRecorder({
      view: app.view, audio: app.audio, result, format: st.format, fps: st.fps, length: st.length, clips: list, titleDur, endDur, record,
      texts: st.texts, renderScale: st.scale, hudSettings: app.hudSettings({ watermark: st.watermark }),
      onProgress: (p, t) => { progress.style.width = (p * 100).toFixed(1) + '%'; status.textContent = `${record ? 'Recording' : 'Preview'} ${fmtTime(t)} / ${fmtTime(st.length)}`; },
      onError: (e) => { status.textContent = 'Recording failed: ' + (e.message || e); done(); },
      onDone: async (out) => {
        done();
        if (!out) { status.textContent = rec.cancelled ? 'Stopped.' : 'Preview finished.'; return; }
        const probe = await probeVideo(out.blob);
        if (st.video?.url) URL.revokeObjectURL(st.video.url);
        st.video = { ...out, url: URL.createObjectURL(out.blob), probe };
        const mb = (out.blob.size / 1048576).toFixed(1);
        status.textContent = probe.ok
          ? `Recorded and checked: ${probe.duration.toFixed(1)} s, ${probe.w}×${probe.h}, ${out.ext.toUpperCase()}, ${mb} MB.`
          : `Recorded ${mb} MB, but the browser could not read the file back to check it.`;
        showVideo(); actions();
      },
    });
    const done = () => { app.recorder = null; app.mode = 'menu'; app.resize(); app.audio.setMusic(false); app.audio.stopAllBeams(); actions(); };
    try {
      app.mode = 'reel';
      await rec.start();
      preview.replaceChildren(rec.comp);
      rec.comp.style.cssText = 'width:auto;height:auto;max-width:100%;max-height:70vh;';
      app.recorder = rec; actions();
    } catch (e) { app.recorder = null; app.mode = 'menu'; app.resize(); status.textContent = e.message || String(e); }
  };

  const actionRow = h('div', { class: 'row' });
  const actions = () => {
    const busy = !!app.recorder;
    actionRow.replaceChildren(...[
      busy ? h('button', { class: 'btn', onclick: () => { app.recorder?.cancel(); status.textContent = 'Stopped.'; } }, 'Stop')
        : h('button', { class: 'btn hot', disabled: !mime, onclick: () => run(true) }, st.video ? 'Record again' : 'Record reel'),
      !busy ? h('button', { class: 'btn', onclick: () => run(false) }, 'Preview') : null,
      busy ? h('button', { class: 'btn small', onclick: () => app.recorder.comp.toBlob((b) => b && saveFile(`${fileBase()}-cover.png`, b).then((r) => toast(r.ok ? 'Cover image saved.' : r.reason))) }, 'Save this frame as cover') : null,
      st.video && !busy ? h('button', { class: 'btn cool', onclick: async () => { const r = await saveFile(`${fileBase()}.${st.video.ext}`, st.video.blob); toast(r.ok ? 'Video saved.' : r.reason); } }, 'Save video') : null,
    ].filter(Boolean));
  };
  const fileBase = () => ('multiverse-mayhem-' + names.join('-vs-')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '').slice(0, 80);

  const clipRows = all.map((x, i) => h('label', { class: 'clip' },
    h('input', { type: 'checkbox', checked: st.picked.has(i), onchange: (e) => { st.fallback = null; if (e.target.checked) st.picked.add(i); else st.picked.delete(i); sum.textContent = summaryText(); } }),
    h('time', { class: 'muted' }, fmtTime(x.peak)), h('span', {}, x.label), h('span', { class: 'muted' }, `${(x.t1 - x.t0).toFixed(1)} s`)));
  const summaryText = () => `${clipSecs().toFixed(1)} s of highlights picked for about ${fightSecs().toFixed(0)} s of action (plus ${titleDur} s title and ${endDur} s end card). Clips past the end are cut.`;
  const sum = h('p', { class: 'sub' }, summaryText());
  const text = (k, label, max = 60) => field(label, h('input', { type: 'text', maxlength: max, value: st.texts[k], oninput: (e) => (st.texts[k] = e.target.value) }));

  app.show(h('div', { class: 'screen wide' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => { app.recorder?.cancel(); app.resultsScreen(result); } }, '← Back'), h('h2', {}, 'Reel Studio'), h('div', { class: 'grow' }), h('span', { class: 'muted' }, names.join(' vs '))),
    !mime ? h('div', { class: 'panel' }, 'This browser cannot record video (no MediaRecorder). Preview still works; use a current Chrome, Edge or Firefox to record.') : null,
    h('div', { class: 'studio' },
      h('div', { style: { display: 'grid', gap: '12px' } }, preview, h('div', { class: 'progress' }, progress), status, actionRow,
        h('p', { class: 'sub' }, 'Recording runs in real time, so a 30-second reel takes 30 seconds. Keep this tab visible while it records. ',
          mime && mime.includes('webm') ? 'This browser records WebM. YouTube and TikTok accept it; Instagram needs MP4, so convert the file first.' : mime ? 'This browser records MP4.' : '')),
      h('div', { style: { display: 'grid', gap: '12px' } },
        h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Format'), chips(Object.entries(REEL_FORMATS).map(([k, f]) => [k, f.label]), st.format, (v) => (st.format = v)),
          h('p', { class: 'label', style: { marginTop: '12px' } }, 'Length'), chips(REEL_LENGTHS.map((n) => [n, n + ' s']), st.length, (v) => { st.length = v; autoPick(); rerender(); }),
          h('div', { class: 'row', style: { marginTop: '12px', gap: '20px' } },
            h('div', {}, h('p', { class: 'label' }, 'Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], st.fps, (v) => (st.fps = v))),
            h('div', {}, h('p', { class: 'label' }, 'Render size'), chips([[0.5, 'Fast'], [0.75, 'Balanced'], [1, 'Full']], st.scale, (v) => (st.scale = v))))),
        h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Cards'),
          text('title', 'Title'), text('subtitle', 'Matchup line', 80), text('question', 'End question'), text('cta', 'Call to action'),
          field('Watermark', h('input', { type: 'text', maxlength: 40, value: st.watermark, oninput: (e) => { st.watermark = e.target.value; app.settings.watermark = e.target.value; store.saveSettings(app.settings); } }))),
        h('div', { class: 'panel' }, h('div', { class: 'top' }, h('h3', { style: { margin: 0 } }, 'Highlights'), h('div', { class: 'grow' }), h('button', { class: 'btn small', onclick: () => { autoPick(); rerender(); } }, 'Auto-pick')),
          all.length ? clipRows : h('p', { class: 'sub' }, 'No highlights were detected, so the reel will use the final seconds of the match.'), sum),
        h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Caption'),
          h('textarea', { 'aria-label': 'Caption', value: st.texts.caption, oninput: (e) => (st.texts.caption = e.target.value) }),
          h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => navigator.clipboard?.writeText(st.texts.caption).then(() => toast('Caption copied.'), () => toast('Copy is not available here; select the text instead.')) }, 'Copy caption'))),
      )),
  ));
  showVideo(); actions();
}
