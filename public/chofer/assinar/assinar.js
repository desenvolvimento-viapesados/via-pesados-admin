/*
 * Chofer: a página de assinatura (/chofer/assinar).
 * Manda nome, CPF e WhatsApp para a função chofer-assinar, que cria a assinatura
 * mensal de R$ 49,90 no Asaas e devolve o link da primeira cobrança. A página leva a pessoa até lá.
 */
(function () {
  var SERVIDOR = 'https://ktjvyysqhsyvjmhumjly.supabase.co/functions/v1/chofer-assinar';
  var form = document.getElementById('form-assinar');
  var erro = form.querySelector('.erro');
  var botao = form.querySelector('.btn-pagar');
  var pronto = document.querySelector('.pronto');

  function digitos(v) { return String(v || '').replace(/\D/g, ''); }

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
  form.cpf.addEventListener('input', function () { form.cpf.value = mascaraCpf(form.cpf.value); });
  form.whatsapp.addEventListener('input', function () { form.whatsapp.value = mascaraFone(form.whatsapp.value); });

  function mostraErro(t) { erro.textContent = t; erro.hidden = false; }

  function avisa(nome) { try { if (window.fbq) fbq('track', nome, { value: 49.9, currency: 'BRL', content_name: 'Chofer' }); } catch (e) {} }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    erro.hidden = true;
    var nome = form.nome.value.replace(/\s+/g, ' ').trim();
    if (nome.length < 5 || nome.indexOf(' ') < 0) return mostraErro('Escreva o seu nome completo.');
    if (digitos(form.cpf.value).length !== 11) return mostraErro('Confira o CPF: são 11 números.');
    if (digitos(form.whatsapp.value).length < 10) return mostraErro('Confira o WhatsApp: DDD e o número do celular.');

    botao.disabled = true; botao.classList.add('carregando');
    botao.querySelector('span').textContent = 'Abrindo o pagamento…';
    avisa('InitiateCheckout');

    fetch(SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: nome, cpf: form.cpf.value, whatsapp: form.whatsapp.value, site: form.site.value }),
    })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (r) {
        if (r && r.ok && r.ja_assina) { form.hidden = true; pronto.hidden = false; return; }
        if (r && r.ok && r.link) { location.href = r.link; return; }
        throw new Error((r && r.error) || 'O pagamento não abriu agora. Tente de novo em instantes.');
      })
      .catch(function (e) {
        mostraErro(e && e.message && !/fetch|network/i.test(e.message) ? e.message : 'Sem conexão agora. Confira a internet e tente de novo.');
        botao.disabled = false; botao.classList.remove('carregando');
        botao.querySelector('span').textContent = 'Ir para o pagamento';
      });
  });
})();
