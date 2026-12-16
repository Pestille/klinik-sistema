// Só no ramo de teste visual: entra com a sessão falsa e abre /celular
localStorage.setItem('klinov_token', 'demo'); localStorage.setItem('klinov_celular_ultimo', String(Date.now())); location.replace('/celular')
