/*
 * Chofer: o checkout próprio (/chofer/assinar). Tudo acontece nesta página, como no checkout do
 * Via Pesados: dados → forma de pagamento → Pix (QR na tela), boleto (linha na tela) ou cartão
 * (formulário na tela) → "você é do Chofer". A função chofer-assinar fala com o Asaas por trás.
 *
 * O token da tentativa fica no sessionStorage: um F5 no meio não perde nada. O cartão nunca é
 * guardado: vai na hora para a função e de lá para o Asaas.
 */
(function () {
  var SERVIDOR = 'https://ktjvyysqhsyvjmhumjly.supabase.co/functions/v1/chofer-assinar';
  var CHAVE = 'chofer_checkout';
  var estado = {};
  try { estado = JSON.parse(sessionStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { estado = {}; }
  function guarda() { try { sessionStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) {} }

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function digitos(v) { return String(v || '').replace(/\D/g, ''); }

  /* ── telas ─────────────────────────────────────────────────────── */
  var vigia = null;
  function ir(nome) {
    $$('.tela').forEach(function (t) { t.hidden = t.getAttribute('data-tela') !== nome; });
    $$('.erro').forEach(function (e) { e.hidden = true; });
    $$('.nome-primeiro').forEach(function (e) { e.textContent = estado.primeiro || 'Tudo certo'; });
    clearInterval(vigia); vigia = null;
    if (nome === 'pix') vigia = setInterval(conferir, 4000);
    window.scrollTo(0, 0);
  }
  function erroEm(tela, texto) { var e = $('[data-tela="' + tela + '"] .erro'); e.textContent = texto; e.hidden = false; }

  function chamar(corpo) {
    return fetch(SERVIDOR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); })
      .then(function (j) {
        if (j && j.ok) return j;
        if (j && (j._status === 404 || j._status === 410)) { recomecar(); }
        throw new Error((j && j.error) || 'O pagamento não abriu agora. Tente de novo em instantes.');
      }, function () { throw new Error('Sem conexão agora. Confira a internet e tente de novo.'); });
  }
  function recomecar() { estado = {}; guarda(); }

  function pixel(evento, extra) {
    try { if (window.fbq) fbq('track', evento, Object.assign({ value: 49.9, currency: 'BRL', content_name: 'Chofer' }, extra || {})); } catch (e) {}
  }
  function pago() {
    if (!estado.comprou) { estado.comprou = true; pixel('Purchase'); }
    $('.zap-numero').textContent = estado.whatsapp || '';
    var nome = estado.primeiro; recomecar(); estado.primeiro = nome; estado.comprou = true; guarda();
    ir('pago');
  }

  /* ── máscaras ──────────────────────────────────────────────────── */
  function mascaraCpf(v) {
    var d = digitos(v).slice(0, 11);
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
  }
  function mascaraFone(v) {
    var d = digitos(v);
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    d = d.slice(0, 11);
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }
  function mascara(input, fn) { input.addEventListener('input', function () { input.value = fn(input.value); }); }
  var fd = $('#f-dados'), fc = $('#f-cartao');
  mascara(fd.cpf, mascaraCpf); mascara(fd.whatsapp, mascaraFone);
  mascara(fc.titular_cpf, mascaraCpf);
  mascara(fc.numero, function (v) { return digitos(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '); });
  mascara(fc.validade, function (v) { var d = digitos(v).slice(0, 4); return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; });
  mascara(fc.cvv, function (v) { return digitos(v).slice(0, 4); });
  mascara(fc.cep, function (v) { var d = digitos(v).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; });

  function ocupado(botao, sim, texto) {
    if (!botao.dataset.texto) botao.dataset.texto = botao.textContent;
    botao.disabled = sim;
    botao.innerHTML = sim ? '<span class="gira"></span>' + (texto || 'Aguarde…') : botao.dataset.texto;
  }

  /* ── 1. dados ──────────────────────────────────────────────────── */
  if (estado.nome) { fd.nome.value = estado.nome; fd.cpf.value = estado.cpf || ''; fd.whatsapp.value = estado.whatsapp || ''; }
  fd.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nome = fd.nome.value.replace(/\s+/g, ' ').trim();
    if (nome.length < 5 || nome.indexOf(' ') < 0) return erroEm('dados', 'Escreva o seu nome completo.');
    if (digitos(fd.cpf.value).length !== 11) return erroEm('dados', 'Confira o CPF: são 11 números.');
    if (digitos(fd.whatsapp.value).length < 11) return erroEm('dados', 'Confira o WhatsApp: DDD e o número do celular, com o 9.');
    var b = $('button[type=submit]', fd); ocupado(b, true, 'Um instante…');
    chamar({ acao: 'dados', nome: nome, cpf: fd.cpf.value, whatsapp: fd.whatsapp.value, site: fd.site.value })
      .then(function (r) {
        estado.primeiro = r.primeiro; estado.nome = nome; estado.cpf = fd.cpf.value; estado.whatsapp = fd.whatsapp.value;
        if (r.ja_assina) { guarda(); ir('ja'); return; }
        estado.token = r.token; guarda();
        pixel('InitiateCheckout');
        ir('forma');
      })
      .catch(function (e) { erroEm('dados', e.message); })
      .then(function () { ocupado(b, false); });
  });

  /* ── 2. forma ──────────────────────────────────────────────────── */
  $$('.forma').forEach(function (botao) {
    botao.addEventListener('click', function () {
      var forma = botao.getAttribute('data-forma');
      pixel('AddPaymentInfo', { payment_type: forma });
      if (forma === 'cartao') { ir('cartao'); return; }
      $$('.forma').forEach(function (x) { x.disabled = true; });
      $('.gerando').hidden = false; $('[data-tela="forma"] .erro').hidden = true;
      chamar({ acao: forma, token: estado.token })
        .then(function (r) {
          if (r.pago) return pago();
          if (forma === 'pix') {
            $('.qr img').src = 'data:image/png;base64,' + r.qr_base64;
            estado.copiaPix = r.copia_cola; guarda();
            ir('pix');
          } else {
            $('.linha-digitavel').textContent = r.linha_digitavel || '';
            $('.linha-digitavel').hidden = !r.linha_digitavel;
            $('[data-copiar="boleto"]').hidden = !r.linha_digitavel;
            estado.linhaBoleto = r.linha_digitavel; guarda();
            var pdf = $('[data-boleto-pdf]'); pdf.hidden = !r.boleto_url; if (r.boleto_url) pdf.href = r.boleto_url;
            $('.vence').textContent = dataBR(r.vence_em);
            ir('boleto');
          }
        })
        .catch(function (e) { if (!estado.token) ir('dados'); erroEm(estado.token ? 'forma' : 'dados', e.message); })
        .then(function () { $$('.forma').forEach(function (x) { x.disabled = false; }); $('.gerando').hidden = true; });
    });
  });
  function dataBR(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }

  /* ── 3a. Pix: pergunta se caiu ─────────────────────────────────── */
  var perguntando = false;
  function conferir() {
    if (perguntando || !estado.token || document.hidden) return;
    perguntando = true;
    chamar({ acao: 'status', token: estado.token })
      .then(function (r) { if (r.pago) pago(); })
      .catch(function () {})
      .then(function () { perguntando = false; });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('[data-tela="pix"]').hidden) conferir(); });

  /* ── copiar ────────────────────────────────────────────────────── */
  $$('[data-copiar]').forEach(function (b) {
    b.addEventListener('click', function () {
      var texto = b.getAttribute('data-copiar') === 'pix' ? estado.copiaPix : estado.linhaBoleto;
      if (!texto) return;
      var feito = function () { var t = b.textContent; b.textContent = 'Copiado ✓'; setTimeout(function () { b.textContent = t; }, 2200); };
      if (navigator.clipboard) navigator.clipboard.writeText(texto).then(feito, function () { copiarVelho(texto); feito(); });
      else { copiarVelho(texto); feito(); }
    });
  });
  function copiarVelho(t) { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); }

  /* ── 3c. cartão ────────────────────────────────────────────────── */
  $('[data-outro-titular]').addEventListener('click', function (ev) {
    var caixa = $('.outro-titular'); caixa.hidden = !caixa.hidden;
    ev.currentTarget.textContent = caixa.hidden ? 'O cartão é de outra pessoa?' : 'O cartão é meu';
  });
  fc.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var outro = !$('.outro-titular').hidden;
    if (digitos(fc.numero.value).length < 13) return erroEm('cartao', 'Confira o número do cartão.');
    if (fc.nome.value.trim().length < 3) return erroEm('cartao', 'Escreva o nome como está no cartão.');
    if (!/^\d{2}\/\d{2}$/.test(fc.validade.value)) return erroEm('cartao', 'Confira a validade do cartão (MM/AA).');
    if (digitos(fc.cvv.value).length < 3) return erroEm('cartao', 'Confira o código de segurança (CVV).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fc.email.value.trim())) return erroEm('cartao', 'Confira o e-mail.');
    if (digitos(fc.cep.value).length !== 8) return erroEm('cartao', 'Confira o CEP.');
    if (!fc.casa.value.trim()) return erroEm('cartao', 'Escreva o número da casa.');
    if (outro && (fc.titular_nome.value.trim().indexOf(' ') < 0 || digitos(fc.titular_cpf.value).length !== 11)) {
      return erroEm('cartao', 'Escreva o nome completo e o CPF do dono do cartão.');
    }
    var b = $('button[type=submit]', fc); ocupado(b, true, 'Pagando…');
    $('[data-tela="cartao"] .erro').hidden = true;
    chamar({
      acao: 'cartao', token: estado.token, autorizar: fc.autorizar.checked,
      cartao: { numero: fc.numero.value, nome: fc.nome.value, validade: fc.validade.value, cvv: fc.cvv.value },
      titular: { email: fc.email.value.trim(), cep: fc.cep.value, numero: fc.casa.value.trim(),
        nome: outro ? fc.titular_nome.value.trim() : '', cpf: outro ? fc.titular_cpf.value : '' },
    })
      .then(function (r) {
        fc.numero.value = ''; fc.cvv.value = '';
        if (r.pago) return pago();
        erroEm('cartao', 'O banco ainda está analisando o pagamento. Assim que aprovar, a gente te chama no WhatsApp.');
      })
      .catch(function (e) { if (!estado.token) ir('dados'); erroEm(estado.token ? 'cartao' : 'dados', e.message); })
      .then(function () { ocupado(b, false); });
  });

  /* ── voltar ────────────────────────────────────────────────────── */
  $$('[data-ir]').forEach(function (b) { b.addEventListener('click', function () { ir(b.getAttribute('data-ir')); }); });

  /* Volta de um F5: com token, segue da escolha da forma. */
  ir(estado.token ? 'forma' : 'dados');
})();
