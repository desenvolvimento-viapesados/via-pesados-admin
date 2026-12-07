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

  // Botão que acompanha no celular: aparece depois que o botão do topo sai da tela.
  var flut = document.querySelector('.flutuante'), ref = document.querySelector('.heroi .botao');
  if (flut && ref && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      var abaixo = !e[0].isIntersecting && e[0].boundingClientRect.top < 0;
      flut.classList.toggle('ver', abaixo);
    }).observe(ref);
  }
})();
