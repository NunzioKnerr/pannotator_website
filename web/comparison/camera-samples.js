'use strict';

const gallery = document.getElementById('camera-samples');
const samples = window.pannotatorComparison?.images ?? [];
const cameraFilter = document.getElementById('sample-camera');
const kindFilter = document.getElementById('sample-kind');
const formatFilter = document.getElementById('sample-format');
const grid = document.getElementById('sample-grid');
const count = document.getElementById('sample-count');
const compare = document.getElementById('compare-samples');
const clear = document.getElementById('clear-samples');
const pair = {a: null, b: null};

function updatePair() {
    for (const side of ['a', 'b']) {
        document.getElementById(`sample-${side}`).textContent = pair[side]?.label ?? 'Choose a sample';
    }
    for (const button of grid.querySelectorAll('button[data-sample]')) {
        const pressed = pair[button.dataset.side]?.media_id === button.dataset.sample;
        button.setAttribute('aria-pressed', String(pressed));
        button.classList.toggle('active', pressed);
    }
    const ready = Boolean(pair.a && pair.b);
    compare.classList.toggle('disabled', !ready);
    compare.setAttribute('aria-disabled', String(!ready));
    clear.disabled = !pair.a && !pair.b;
    if (ready) {
        const params = new URLSearchParams({a: pair.a.media_id, b: pair.b.media_id});
        compare.href = `collect_panorama_comparison.html?${params}`;
    } else {
        compare.removeAttribute('href');
    }
}

function sampleCard(sample) {
    const card = document.createElement('article');
    card.className = 'sample-card';
    const thumbnail = new Image();
    thumbnail.src = `web/comparison/${sample.thumbnail_path}`;
    thumbnail.alt = '';
    thumbnail.width = 640;
    thumbnail.height = 320;
    thumbnail.loading = 'lazy';
    thumbnail.decoding = 'async';

    const body = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = sample.camera;
    const detail = document.createElement('p');
    detail.textContent = `${sample.description} · ${sample.width} × ${sample.height}`;
    const filename = document.createElement('p');
    filename.className = 'sample-filename';
    filename.textContent = sample.paired_source_name ? `${sample.source_name} + ${sample.paired_source_name}` : sample.source_name;
    const actions = document.createElement('div');
    actions.className = 'sample-actions';

    for (const side of ['a', 'b']) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-sm btn-outline-primary';
        button.dataset.side = side;
        button.dataset.sample = sample.media_id;
        button.textContent = `Use as ${side.toUpperCase()}`;
        button.setAttribute('aria-label', `Use ${sample.label} as ${side.toUpperCase()}`);
        button.addEventListener('click', () => {
            const other = side === 'a' ? 'b' : 'a';
            if (pair[other] === sample) pair[other] = null;
            pair[side] = pair[side] === sample ? null : sample;
            updatePair();
        });
        actions.append(button);
    }

    body.append(heading, detail, filename);
    if (sample.processing_note) {
        const note = document.createElement('p');
        note.className = 'sample-filename';
        note.textContent = sample.processing_note;
        body.append(note);
    }
    body.append(actions);
    card.append(thumbnail, body);
    return card;
}

function renderGallery() {
    const visible = samples.filter(sample =>
        (!cameraFilter.value || sample.camera === cameraFilter.value) &&
        (!kindFilter.value || sample.kind === kindFilter.value) &&
        (!formatFilter.value || sample.source_format === formatFilter.value)
    );
    grid.replaceChildren(...visible.map(sampleCard));
    count.textContent = visible.length ? `${visible.length} of ${samples.length} samples` : 'No samples match these filters.';
    updatePair();
}

if (gallery && samples.length) {
    const cameras = [...new Set(samples.map(sample => sample.camera))];
    cameras.sort().forEach(camera => cameraFilter.add(new Option(camera, camera)));
    cameraFilter.addEventListener('change', renderGallery);
    kindFilter.addEventListener('change', renderGallery);
    formatFilter.addEventListener('change', renderGallery);
    clear.addEventListener('click', () => {
        pair.a = null;
        pair.b = null;
        updatePair();
    });
    renderGallery();
} else if (count) {
    count.textContent = 'The sample catalogue could not be loaded.';
}
