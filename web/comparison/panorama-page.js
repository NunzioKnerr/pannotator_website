'use strict';

const viewerFrame = document.getElementById('panorama-viewer');
const viewerLink = document.getElementById('open-panorama-viewer');
const pageParams = new URLSearchParams(location.search);
const viewerUrl = new URL(viewerLink.getAttribute('href'), location.href);

for (const side of ['a', 'b']) {
    const id = pageParams.get(side);
    if (id) viewerUrl.searchParams.set(side, id);
}

function updateViewerTheme() {
    const theme = document.body.classList.contains('quarto-dark') ? 'dark' : 'light';
    viewerUrl.searchParams.set('theme', theme);
    viewerLink.href = viewerUrl.href;
    try {
        const root = viewerFrame.contentDocument?.documentElement;
        if (root) root.dataset.theme = theme;
    } catch (_) {
        // The fixed-height fallback and standalone link still work on file URLs.
    }
}

let viewerSizeObserver;
viewerFrame.addEventListener('load', () => {
    updateViewerTheme();
    viewerSizeObserver?.disconnect();
    try {
        const body = viewerFrame.contentDocument?.body;
        if (!body) return;
        const resize = () => {
            viewerFrame.style.height = Math.ceil(body.getBoundingClientRect().height + 2) + 'px';
        };
        viewerSizeObserver = new ResizeObserver(resize);
        viewerSizeObserver.observe(body);
        resize();
    } catch (_) {
        // Cross-origin restrictions can apply when opening the HTML as a local file.
    }
});
updateViewerTheme();
viewerFrame.src = viewerUrl.href;
new MutationObserver(updateViewerTheme).observe(document.body, {attributes: true, attributeFilter: ['class']});
