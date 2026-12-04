/* ============================================
   24002120307 董文博（dwb）
   iconfont 风格 SVG 图标库 —— 采用 symbol + use 方式引用
   图标设计参考 iconfont.cn 线性/面性图标风格
   ============================================ */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('style', 'display:none');
  svg.setAttribute('xmlns', NS);
  svg.innerHTML = [
    '<symbol id="i-home" viewBox="0 0 24 24" fill="currentColor">',
    '  <path fill-rule="evenodd" d="M12 3 2.8 11H5v9h5.5v-6h3v6H19v-9h2.2z M11 15v5h2v-5z"/>',
    '</symbol>',
    '<symbol id="i-service" viewBox="0 0 24 24" fill="currentColor">',
    '  <path d="M12 2.6 4.2 5.5v6.1c0 4.3 3.2 8 7.8 9.8 4.6-1.8 7.8-5.5 7.8-9.8V5.5z"/>',
    '  <path d="M9.4 12l1.9 1.9 3.6-3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    '</symbol>',
    '<symbol id="i-ai" viewBox="0 0 24 24" fill="currentColor">',
    '  <path d="M12 3.2 14.3 9.7 20.8 12l-6.5 2.3L12 20.8l-2.3-6.5L3.2 12l6.5-2.3z"/>',
    '</symbol>',
    '<symbol id="i-mall" viewBox="0 0 24 24" fill="currentColor">',
    '  <path d="M6.3 8h11.4l-.9 11.3a1.6 1.6 0 0 1-1.6 1.5H8.8a1.6 1.6 0 0 1-1.6-1.5z"/>',
    '  <path d="M9 8V6.8a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    '</symbol>',
    '<symbol id="i-mine" viewBox="0 0 24 24" fill="currentColor">',
    '  <path d="M12 11.6a4.3 4.3 0 1 0-4.3-4.3A4.3 4.3 0 0 0 12 11.6zm0 2.1c-4.5 0-7.6 2.3-7.6 5.1V20h15.2v-1.2c0-2.8-3.1-5.1-7.6-5.1z"/>',
    '</symbol>'
  ].join('');
  function dwb_mount() {
    if (document.body) document.body.insertBefore(svg, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', dwb_mount);
  else dwb_mount();
})();
