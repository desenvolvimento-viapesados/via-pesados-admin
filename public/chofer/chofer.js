/*
 * Chofer: o vídeo de vendas e os botões das duas páginas (/chofer e /chofer/video).
 *
 * WHATSAPP é o número para onde TODOS os botões "Quero o Chofer" mandam. Trocar aqui vale
 * para as duas páginas. Por enquanto é o WhatsApp de vendas, até o número do Chofer existir.
 */
(function () {
  var WHATSAPP = '5533988144005';
  var MENSAGEM = 'Quero o Chofer';

  // Botões: todo link com data-zap vira o link do WhatsApp (o medicao.js conta o clique como Contato).
  document.querySelectorAll('a[data-zap]').forEach(function (a) {
    a.href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(MENSAGEM);
    a.target = '_blank'; a.rel = 'noopener';
  });

  function avisa(nome, dados) { try { if (window.fbq) fbq('trackCustom', nome, dados || {}); } catch (e) {} }

  // O vídeo: começa mudo; o toque volta ao início com som. Depois, o toque pausa e retoma.
  var caixa = document.querySelector('.vsl');
  if (caixa) {
    var v = caixa.querySelector('video'), barra = caixa.querySelector('.barra i');
    var trava = document.querySelector('.trava'), libera = trava ? Number(trava.dataset.libera || 60) : 0;
    var visto = 0, ultimo = null, marcos = {};
    if (trava && localStorage.getItem('chofer_liberado')) trava.classList.add('aberta');

    v.muted = true; v.loop = true;
    var p = v.play(); if (p && p.catch) p.catch(function () {});

    caixa.addEventListener('click', function () {
      if (!caixa.classList.contains('ouvindo')) {
        caixa.classList.add('ouvindo'); v.loop = false; v.muted = false; v.currentTime = 0; v.play();
        avisa('VSL_ouviu');
        return;
      }
      if (v.paused) { v.play(); caixa.classList.remove('pausado'); } else { v.pause(); caixa.classList.add('pausado'); }
    });
    v.addEventListener('ended', function () { caixa.classList.add('pausado'); });

    v.addEventListener('timeupdate', function () {
      if (!caixa.classList.contains('ouvindo')) { ultimo = null; return; }
      var t = v.currentTime;
      if (barra && v.duration) barra.style.width = (100 * t / v.duration).toFixed(2) + '%';
      // tempo assistido de verdade (pular para frente não conta)
      if (ultimo !== null && t > ultimo && t - ultimo < 1.5 * (v.playbackRate || 1)) visto += t - ultimo;
      ultimo = t;
      [25, 50, 75, 95].forEach(function (m) {
        if (!marcos[m] && v.duration && t / v.duration * 100 >= m) { marcos[m] = 1; avisa('VSL_' + m); }
      });
      if (trava && !trava.classList.contains('aberta') && visto >= libera) {
        trava.classList.add('aberta'); localStorage.setItem('chofer_liberado', '1'); avisa('VSL_liberou');
      }
    });
    v.addEventListener('seeking', function () { ultimo = null; });
  }

  // A onda dos áudios no WhatsApp de exemplo: barras de altura variada, sempre as mesmas.
  document.querySelectorAll('.onda').forEach(function (o, k) {
    var n = Number(o.dataset.n || 30), h = '', x = 7 + k * 13;
    for (var i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; h += '<i style="height:' + (18 + Math.round(82 * x / 233280)) + '%"></i>'; }
    o.innerHTML = h;
  });

  // Os áudios de verdade: o motorista pergunta e o Chofer responde. Tocar o do motorista
  // emenda a resposta do Chofer, como numa conversa.
  var som = new Audio(), atual = null;
  function barras(el, k) {
    var bs = el.querySelectorAll('.onda i'), n = Math.round(bs.length * k);
    bs.forEach(function (b, i) { b.classList.toggle('v', i < n); });
  }
  function parar() {
    if (!atual) return;
    atual.classList.remove('tocando'); barras(atual, 0); atual = null; som.pause();
  }
  function tocar(el) {
    var era = atual === el; parar(); if (era) return;
    document.querySelectorAll('video').forEach(function (v) { if (!v.muted) v.pause(); });
    atual = el; el.classList.add('tocando'); som.src = el.dataset.audio; som.currentTime = 0;
    var p = som.play(); if (p && p.catch) p.catch(parar);
    avisa('Audio_ouviu', { qual: el.dataset.audio.split('/').pop() });
  }
  som.addEventListener('timeupdate', function () { if (atual && som.duration) barras(atual, som.currentTime / som.duration); });
  som.addEventListener('ended', function () {
    var el = atual; parar();
    if (el && el.classList.contains('eu')) {
      var irmaos = Array.prototype.slice.call(el.parentNode.querySelectorAll('[data-audio]'));
      var prox = irmaos[irmaos.indexOf(el) + 1];
      if (prox) setTimeout(function () { tocar(prox); }, 450);
    }
  });
  document.querySelectorAll('[data-audio]').forEach(function (el) {
    el.addEventListener('click', function () { tocar(el); });
  });

  // A conversa de exemplo rola sozinha até a última mensagem quando aparece na tela.
  if ('IntersectionObserver' in window) {
    var ioChat = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        ioChat.unobserve(e.target);
        var c = e.target, fim = c.scrollHeight - c.clientHeight;
        if (fim <= 0) return;
        setTimeout(function () {
          var t0 = null, de = c.scrollTop;
          (function passo(t) {
            if (t0 === null) t0 = t;
            var k = Math.min(1, (t - t0) / 3800), ease = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            c.scrollTop = de + (fim - de) * ease;
            if (k < 1) requestAnimationFrame(passo);
          })(performance.now());
        }, 1600);
      });
    }, { threshold: .6 });
    document.querySelectorAll('.zap-chat').forEach(function (c) { ioChat.observe(c); });
  }

  // Entrada suave das partes ao rolar a página.
  var els = document.querySelectorAll('.rev');
  if (!('IntersectionObserver' in window)) els.forEach(function (e) { e.classList.add('no-ar'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('no-ar'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
})();
