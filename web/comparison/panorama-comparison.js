'use strict';
const comparisonWrap = x => ((x % 1) + 1) % 1;
function comparisonHeadingOffset(a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw Error('Both images need accepted compass headings.');
    return ((a - b + 180) % 360 + 360) % 360 - 180;
}
function comparisonView(view) {
    const zoom = Math.max(1, Math.min(128, view.zoom));
    return {zoom, u:comparisonWrap(view.u), v:Math.max(.5 / zoom, Math.min(1 - .5 / zoom, view.v))};
}
function drawComparisonLayer(ctx, image, width, height, view, offset) {
    const w = width * view.zoom, h = height * view.zoom;
    const left = width / 2 - (view.u + offset / 360) * w, top = height / 2 - view.v * h;
    for (let k = Math.floor(-left / w); k <= Math.floor((width - left) / w); k++) {
        ctx.drawImage(image, left + k * w, top, w, h);
    }
}
function renderComparison(ctx, a, b, width, height, view, wipe, offset) {
    ctx.clearRect(0, 0, width, height);
    if (!a || !b) return;
    drawComparisonLayer(ctx, b, width, height, view, offset);
    ctx.save();ctx.beginPath();ctx.rect(0, 0, width * Math.max(0, Math.min(100, wipe)) / 100, height);ctx.clip();
    drawComparisonLayer(ctx, a, width, height, view, 0);ctx.restore();
}
if (typeof module !== 'undefined') module.exports = {comparisonWrap, comparisonHeadingOffset, comparisonView, drawComparisonLayer, renderComparison};
if (typeof document !== 'undefined' && document.getElementById('comparison-canvas')) (function() {
    const el = id => document.getElementById(id), canvas = el('comparison-canvas'), ctx = canvas.getContext('2d');
    const catalogue = window.pannotatorComparison?.images ?? [];
    const params = new URLSearchParams(location.search);
    document.documentElement.dataset.theme = params.get('theme') === 'dark' ? 'dark' : 'light';
    document.querySelector('header').hidden = window.parent !== window;
    let selected = {a:null,b:null}, loaded = {a:null,b:null}, revisions = {a:0,b:0};
    let view = {zoom:1,u:.5,v:.5}, offset = 0, dragging = null;
    const localUrls = {a:null,b:null};
    function fail(message) {el('error').textContent = message;}
    function draw() {
        const width = canvas.clientWidth, height = canvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.round(width * dpr);canvas.height = Math.round(height * dpr);
        }
        ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled = true;ctx.imageSmoothingQuality = 'high';
        renderComparison(ctx,loaded.a,loaded.b,width,height,view,Number(el('wipe').value),offset);
        const wipe = Number(el('wipe').value);
        el('divider').style.left = wipe + '%';el('wipe-value').textContent = wipe.toFixed(1).replace('.0','') + '% A';
        el('zoom-level').textContent = view.zoom.toFixed(2) + '×';
    }
    function report() {
        const ready = Boolean(loaded.a && loaded.b);
        el('stage').dataset.ready = String(ready);
        const names = ['a','b'].map(side => loaded[side] ? `${side.toUpperCase()} ${loaded[side].naturalWidth} × ${loaded[side].naturalHeight}` : `${side.toUpperCase()} loading`);
        el('status').textContent = `${ready ? 'Ready' : 'Loading'} · Full resolution · ${names.join(' · ')}${ready && selected.a.original_path === selected.b.original_path ? ' · Same image selected' : ''}`;
        el('align-north').disabled = !ready || !Number.isFinite(selected.a.heading_true_deg) || !Number.isFinite(selected.b.heading_true_deg);
        for (const id of ['swap','pixels','zoom-in','zoom-out','fit','reset-alignment','offset','wipe','divider-handle']) el(id).disabled = !ready;
        draw();
    }
    function describe(side) {
        const row = selected[side];
        const uncertainty = Number.isFinite(row.heading_uncertainty_deg) ? ` ± ${row.heading_uncertainty_deg.toFixed(2)}°` : '';
        const heading = Number.isFinite(row.heading_true_deg) ? ` · ${row.heading_true_deg.toFixed(2)}° true${uncertainty}` : '';
        const dimensions = row.width ? `${row.width} × ${row.height}` : 'Reading image dimensions…';
        el('info-' + side).textContent = row.local ? `${row.label} · ${dimensions}` : `${row.description} · ${dimensions} processed${heading}`;
    }
    function setOffset(value, source = 'Manual alignment', syncInput = true) {
        if (!Number.isFinite(value) || value < -180 || value > 180) throw Error('Enter a B yaw offset between −180 and 180 degrees.');
        offset = value;
        if (syncInput) el('offset').value = String(Number(value.toFixed(3)));
        el('alignment-info').textContent = `${source}; B yaw offset ${offset.toFixed(1)}°. Display only.`;
        draw();
    }
    function resetAlignment() {setOffset(0,'Pixel alignment');}
    async function load(side) {
        const revision = ++revisions[side], row = selected[side];loaded[side] = null;report();describe(side);
        const path = row.original_path;
        try {
            const image = new Image();image.decoding = 'async';
            await new Promise((resolve,reject) => {image.onload = resolve;image.onerror = () => reject(Error(`Could not load image ${side.toUpperCase()}: ${row.media_id}`));image.src = path;});
            if (revision !== revisions[side]) return;
            if (Math.abs(image.naturalWidth / image.naturalHeight - 2) > .005) throw Error(`Image ${side.toUpperCase()} must be a full 2:1 equirectangular panorama.`);
            loaded[side] = image;
            if (row.local) {row.width = image.naturalWidth;row.height = image.naturalHeight;describe(side);}
            report();
        } catch(e) {
            if (revision !== revisions[side]) return;
            fail(e.message);report();el('status').textContent = 'Image load failed. Choose another image to continue.';
        }
    }
    function choose(side) {
        const index = Number(el('image-' + side).value);
        if (!Number.isInteger(index) || !catalogue[index]) return;
        if (localUrls[side]) {URL.revokeObjectURL(localUrls[side]);localUrls[side] = null;}
        selected[side] = catalogue[index];el('file-' + side).value = '';fail('');resetAlignment();load(side);
    }
    for (const side of ['a','b']) {
        el('image-' + side).addEventListener('change',() => choose(side));
        el('file-' + side).addEventListener('change',() => {
            const file = el('file-' + side).files[0];if (!file) return;
            if (localUrls[side]) URL.revokeObjectURL(localUrls[side]);
            const url = URL.createObjectURL(file);localUrls[side] = url;
            selected[side] = {media_id:file.name,label:file.name,original_path:url,local:true};
            el('image-' + side).value = '';fail('');resetAlignment();load(side);
        });
    }
    el('wipe').addEventListener('input',draw);
    function zoomTo(value) {view = comparisonView({...view,zoom:value});draw();}
    el('zoom-in').onclick = () => zoomTo(view.zoom * 1.5);
    el('zoom-out').onclick = () => zoomTo(view.zoom / 1.5);
    el('fit').onclick = () => {view = {zoom:1,u:.5,v:.5};draw();};
    el('pixels').onclick = () => {if (loaded.a) zoomTo(loaded.a.naturalWidth / canvas.clientWidth);};
    canvas.addEventListener('keydown',event => {
        if (!loaded.a || !loaded.b) return;
        const keys = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_','Home'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Home') {view = {zoom:1,u:.5,v:.5};draw();return;}
        if (event.key === '+' || event.key === '=') {zoomTo(view.zoom * 1.5);return;}
        if (event.key === '-' || event.key === '_') {zoomTo(view.zoom / 1.5);return;}
        const step = (event.shiftKey ? .1 : .025) / view.zoom;
        view = comparisonView({...view,
            u:view.u + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
            v:view.v + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0)});
        draw();
    });
    el('offset').addEventListener('input',() => {
        const text = el('offset').value.trim();
        try {if (!text) throw Error('Enter a B yaw offset.');setOffset(Number(text),'Manual alignment',false);fail('');} catch(e) {fail(e.message);}
    });
    el('reset-alignment').onclick = () => {resetAlignment();fail('');};
    el('align-north').onclick = () => {
        try {setOffset(comparisonHeadingOffset(selected.a.heading_true_deg,selected.b.heading_true_deg),'Accepted compass headings');fail('');}
        catch(e) {fail(e.message);}
    };
    el('swap').onclick = () => {
        [selected.a,selected.b] = [selected.b,selected.a];[loaded.a,loaded.b] = [loaded.b,loaded.a];
        [localUrls.a,localUrls.b] = [localUrls.b,localUrls.a];
        // Invalidates any earlier image loads before swapping the visible pair.
        revisions.a++;revisions.b++;
        for (const side of ['a','b']) {const index = catalogue.indexOf(selected[side]);el('image-' + side).value = index < 0 ? '' : String(index);el('file-' + side).value = '';describe(side);}
        view.u = comparisonWrap(view.u + offset / 360);setOffset(-offset,'Swapped alignment');report();
    };
    canvas.addEventListener('wheel',event => {
        event.preventDefault();if (!loaded.a || !loaded.b) return;
        const bounds = canvas.getBoundingClientRect(), x = (event.clientX - bounds.left) / bounds.width - .5, y = (event.clientY - bounds.top) / bounds.height - .5;
        const oldZoom = view.zoom, newZoom = Math.max(1,Math.min(128,oldZoom * Math.exp(-event.deltaY * .001)));
        view = comparisonView({zoom:newZoom,u:view.u + x * (1 / oldZoom - 1 / newZoom),v:view.v + y * (1 / oldZoom - 1 / newZoom)});draw();
    },{passive:false});
    canvas.addEventListener('pointerdown',event => {
        if (!loaded.a || !loaded.b || event.button !== 0) return;
        dragging = {x:event.clientX,y:event.clientY,id:event.pointerId};canvas.setPointerCapture(event.pointerId);canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove',event => {
        if (!dragging || event.pointerId !== dragging.id) return;
        view = comparisonView({...view,u:view.u - (event.clientX - dragging.x) / (canvas.clientWidth * view.zoom),v:view.v - (event.clientY - dragging.y) / (canvas.clientHeight * view.zoom)});
        dragging.x = event.clientX;dragging.y = event.clientY;draw();
    });
    function endDrag() {dragging = null;canvas.classList.remove('dragging');}
    canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);
    const handle = el('divider-handle');let wiping = false;
    function moveWipe(event) {
        const bounds = canvas.getBoundingClientRect();el('wipe').value = Math.max(0,Math.min(100,(event.clientX - bounds.left) / bounds.width * 100));draw();
    }
    handle.addEventListener('pointerdown',event => {if (event.button !== 0) return;wiping = true;handle.setPointerCapture(event.pointerId);moveWipe(event);});
    handle.addEventListener('pointermove',event => {if (wiping) moveWipe(event);});
    for (const event of ['pointerup','pointercancel','lostpointercapture']) handle.addEventListener(event,() => {wiping = false;});
    handle.addEventListener('keydown',event => {
        const keys = {ArrowLeft:-1,ArrowRight:1,Home:0,End:100};if (!(event.key in keys)) return;event.preventDefault();
        el('wipe').value = event.key === 'Home' || event.key === 'End' ? keys[event.key] : Math.max(0,Math.min(100,Number(el('wipe').value) + keys[event.key]));draw();
    });
    new ResizeObserver(draw).observe(el('stage'));
    window.addEventListener('beforeunload',() => {for (const url of Object.values(localUrls)) if (url) URL.revokeObjectURL(url);});
    try {
        if (!catalogue.length) throw Error('The sample catalogue could not be loaded.');
        el('align-north').hidden = catalogue.filter(row => Number.isFinite(row.heading_true_deg)).length < 2;
        for (const side of ['a','b']) {
            const localOption = new Option('Local image selected','');localOption.disabled = true;el('image-' + side).add(localOption);
            const groups = new Map();
            catalogue.forEach((row,i) => {
                if (!groups.has(row.camera)) {
                    const group = document.createElement('optgroup');
                    group.label = row.camera;
                    groups.set(row.camera, group);
                    el('image-' + side).append(group);
                }
                groups.get(row.camera).append(new Option(`${row.description} · ${row.source_name}`, String(i)));
            });
        }
        const indexA = catalogue.findIndex(row => row.media_id === params.get('a'));
        const indexB = catalogue.findIndex(row => row.media_id === params.get('b'));
        const left = indexA < 0 ? 0 : indexA;
        const otherCamera = catalogue.findIndex(row => row.camera !== catalogue[left].camera);
        const right = indexB < 0 ? Math.max(otherCamera, 0) : indexB;
        el('image-a').value = String(left);el('image-b').value = String(right);choose('a');choose('b');
    } catch(e) {fail(e.message);el('status').textContent = 'Comparison unavailable.';}
})();
