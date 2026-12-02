// Auto TP para /hunt for PokeIdle — Teleporta automaticamente para a melhor hunt
// Utiliza os cálculos exatos do /hunt (XP/h, Ouro/h, Shiny, etc.) e aplica os controles
// de segurança de combate e do servidor.
(function (root) {
  'use strict';
  const PIH = (root.__pokeidleHunt ??= {});

  const CHAVE_CFG = 'pokeidle-hunt:autotp:v1';
  const PADRAO_CFG = {
    ligado: false,
    criterio: 'auto', // 'auto' (segue a aba ativa do /hunt: XP, Ouro, etc.), ou 'xp', 'ouro', 'shiny', 'fragmento'
    soLiberadas: true,
  };

  const lerJson = (k, padrao) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; }
  };
  const gravarJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* localStorage indisponível */ }
  };

  const cfg = { ...PADRAO_CFG, ...lerJson(CHAVE_CFG, {}) };
  const salvarCfg = () => gravarJson(CHAVE_CFG, cfg);

  // ---- Limites e Cooldowns de Segurança ----------------------------------------------------
  const PORTA_HUNT_MS = 12_000;    // O servidor rejeita troca nos primeiros 10 s após entrar
  const FOLGA_TRAVA_MS = 500;     // Margem de folga sobre a trava de combate contra latência
  const INTERVALO_MIN_MS = 3_000; // Intervalo mínimo absoluto entre dois comandos
  const MAX_POR_HORA = 60;        // Teto de comandos por hora
  const ESPERA_HUNT_MIN_MS = 5_000;
  const ESPERA_HUNT_MAX_MS = 60_000;
  const CHECAR_A_CADA_MS = 15_000;// Reavaliação periódica

  // ---- Estado do Jogo ---------------------------------------------------------------------
  let welcome = null;
  let eu = null;
  let huntAtual = null;
  let entrouEm = Date.now();
  let desvio = 0;
  let ultimoServidorAgora = null;
  const agoraServidor = () => Date.now() + desvio;

  // Monitoramento de combate e mobs na sala
  const vivos = new Map();
  let viuSelvagem = false;
  const naoSelvagem = (m) => m.bn || m.ti !== undefined || m.cura || m.tm || m.depot || m.tr;

  function aplicarCampo(m) {
    for (const x of m?.mobs ?? []) {
      if (naoSelvagem(x)) continue;
      viuSelvagem = true;
      if (x.x) vivos.set(x.s, false);
      else if (x.x === false || !vivos.has(x.s)) vivos.set(x.s, true);
    }
    for (const slot of m?.fora ?? []) vivos.delete(slot);
  }

  const campoSemVivo = () => viuSelvagem && ![...vivos.values()].some(Boolean);

  // ---- Freio de Envio ---------------------------------------------------------------------
  const enviados = [];
  function enviarComFreio(msg) {
    if (typeof PIH.enviar !== 'function') return false;
    const agora = Date.now();
    while (enviados.length && agora - enviados[0] > 3_600_000) enviados.shift();
    if (enviados.length >= MAX_POR_HORA) return false;
    if (enviados.length && agora - enviados.at(-1) < INTERVALO_MIN_MS) return false;
    if (!PIH.enviar(msg)) return false;
    enviados.push(agora);
    return true;
  }

  const proximaTentativa = new Map();
  function enviarComEspera(chave, msg, esperaMs) {
    if ((proximaTentativa.get(chave) ?? 0) > Date.now()) return false;
    if (!enviarComFreio(msg)) return false;
    proximaTentativa.set(chave, Date.now() + esperaMs);
    return true;
  }

  // ---- Verificação de Saída Livre (Sem Combate) --------------------------------------------
  function saidaLivre() {
    if (!eu) return false;
    if (campoSemVivo()) return true;
    if ((Number(eu.combateOndaSeq) || 0) < (Number(eu.ondaSeq) || 0)) return true;
    return agoraServidor() >= (Number(eu.centroLivreEm) || 0) + FOLGA_TRAVA_MS;
  }

  // ---- Controle de Teleport ----------------------------------------------------------------
  let huntDesejada = null;
  let nomeHuntDesejada = '';
  let tentativasHunt = 0;
  let alvoDasTentativas = null;
  let statusTexto = 'Iniciando...';
  let alarmeTrava = null;

  function obterMelhorHunt() {
    // 1. Tenta obter o cálculo mais recente já pronto pelo /hunt
    const ultimo = PIH.ultimo;
    const ordem = cfg.criterio === 'auto'
      ? (PIH.prefs?.ordem ?? 'xp')
      : cfg.criterio;

    let linhas = null;

    if (ultimo?.r?.linhas?.length) {
      // Se a ordem ativa no /hunt for a mesma desejada, reaproveita as linhas
      if (cfg.criterio === 'auto' || PIH.prefs?.ordem === ordem) {
        linhas = ultimo.r.linhas;
      }
    }

    // 2. Se não houver cálculo recente compatível, roda o motor do /hunt diretamente
    if (!linhas && PIH.engine?.analisar && eu?.activeId) {
      const pk = (eu.pokemons ?? []).find((p) => p.id === eu.activeId);
      if (pk && PIH.calculo?.contexto && ultimo?.jogo) {
        try {
          const ctx = PIH.calculo.contexto(ultimo.jogo, pk);
          const r = PIH.engine.analisar(pk, ctx, {
            ordem,
            soLiberadas: cfg.soLiberadas,
            comPocao: true,
          });
          linhas = r?.linhas;
        } catch (e) {
          console.warn('[pokeidle-autotp] Erro ao analisar:', e);
        }
      }
    }

    if (!linhas || !linhas.length) return null;

    // A primeira hunt válida, viável e liberada
    const topo = linhas.find((l) => !l.inviavel && (cfg.soLiberadas ? l.liberada : true));
    return topo ?? null;
  }

  function tentarTrocarHunt() {
    if (!cfg.ligado || !huntDesejada || !eu || !huntAtual) return;

    if (huntDesejada === huntAtual) {
      statusTexto = `Na melhor hunt: ${nomeHuntDesejada || huntAtual}`;
      huntDesejada = null;
      tentativasHunt = 0;
      atualizarUI();
      return;
    }

    if (eu.noCentro || eu.safari?.dentro || eu.casa?.dentro || eu.boss?.arena) {
      statusTexto = 'Pausado (área especial)';
      atualizarUI();
      return;
    }

    const tempoNaHunt = Date.now() - entrouEm;
    if (tempoNaHunt < PORTA_HUNT_MS) {
      const restam = Math.ceil((PORTA_HUNT_MS - tempoNaHunt) / 1000);
      statusTexto = `Aguardando cooldown da hunt (${restam}s)...`;
      atualizarUI();
      return;
    }

    if (!saidaLivre()) {
      const falta = (Number(eu.centroLivreEm) || 0) + FOLGA_TRAVA_MS - agoraServidor();
      statusTexto = `Aguardando saída de combate (${nomeHuntDesejada})...`;
      atualizarUI();
      if (falta > 0 && falta < 10_000 && !alarmeTrava) {
        alarmeTrava = setTimeout(() => {
          alarmeTrava = null;
          tentarTrocarHunt();
        }, falta + 50);
      }
      return;
    }

    if (alvoDasTentativas !== huntDesejada) {
      alvoDasTentativas = huntDesejada;
      tentativasHunt = 0;
    }

    const espera = Math.min(ESPERA_HUNT_MAX_MS, ESPERA_HUNT_MIN_MS * 2 ** tentativasHunt);
    statusTexto = `Teleportando para ${nomeHuntDesejada || huntDesejada}...`;
    atualizarUI();

    if (enviarComEspera(`hunt:${huntDesejada}`, { t: 'hunt.select', slug: huntDesejada }, espera)) {
      tentativasHunt++;
    }
  }

  function avaliar() {
    if (!welcome || !eu) return;
    if (!cfg.ligado) {
      statusTexto = 'Auto TP desligado';
      atualizarUI();
      return;
    }

    const melhor = obterMelhorHunt();
    if (melhor) {
      nomeHuntDesejada = melhor.nome;
      if (melhor.slug !== huntAtual) {
        huntDesejada = melhor.slug;
        statusTexto = `Melhor rota: ${melhor.nome}. Preparando TP...`;
      } else {
        huntDesejada = null;
        statusTexto = `Você já está na melhor hunt: ${melhor.nome} ✓`;
      }
    } else {
      statusTexto = 'Calculando melhor hunt...';
    }

    atualizarUI();
    tentarTrocarHunt();
  }

  // ---- Inscrição nos Eventos do Jogo -------------------------------------------------------
  PIH.on('welcome', (m) => {
    welcome = m;
  });

  PIH.on('campo.init', (m) => {
    vivos.clear();
    viuSelvagem = false;
    aplicarCampo(m);
    tentarTrocarHunt();
  });

  PIH.on('campo', (m) => {
    aplicarCampo(m);
    tentarTrocarHunt();
  });

  PIH.on('estado', (e) => {
    eu = e;
    if (e?.servidorAgora && e.servidorAgora !== ultimoServidorAgora) {
      ultimoServidorAgora = e.servidorAgora;
      desvio = e.servidorAgora - Date.now();
    }
    if ((e?.huntSlug ?? null) !== huntAtual) {
      huntAtual = e?.huntSlug ?? null;
      entrouEm = Date.now();
      tentativasHunt = 0;
    }
    tentarTrocarHunt();
  });

  // Loop de checagem periódica
  setInterval(avaliar, CHECAR_A_CADA_MS);

  // ---- Interface e Helpers -----------------------------------------------------------------
  function atualizarUI() {
    const rootEl = root.document?.querySelector('.pih-autotp-bar');
    if (rootEl) {
      rootEl.classList.toggle('ligado', !!cfg.ligado);
    }
    const chk = root.document?.querySelector('#pih-autotp-check');
    if (chk && chk.checked !== !!cfg.ligado) {
      chk.checked = !!cfg.ligado;
    }
    const badge = root.document?.querySelector('#pih-autotp-badge-btn');
    if (badge) {
      badge.textContent = cfg.ligado ? 'ATIVO' : 'DESLIGADO';
      badge.classList.toggle('on', !!cfg.ligado);
      badge.classList.toggle('off', !cfg.ligado);
    }
    const el = root.document?.querySelector('#pih-autotp-status');
    if (el) el.textContent = statusTexto;
  }

  function statusHtml() {
    const criterioRotulos = {
      auto: 'Seguir aba do /hunt',
      xp: 'XP/h',
      ouro: 'Ouro/h',
      shiny: 'Shiny/h',
      fragmento: 'Fragmento/h',
    };

    return `<div class="pih-autotp-bar ${cfg.ligado ? 'ligado' : ''}">
      <div class="pih-autotp-linha">
        <label class="pih-autotp-switch" title="Clique para ativar/desativar o Auto TP">
          <input type="checkbox" id="pih-autotp-check" ${cfg.ligado ? 'checked' : ''}>
          <span class="pih-autotp-slider"></span>
          <span class="pih-autotp-label">🚀 <b>Auto TP</b> <span class="pih-autotp-credito">made by: Shaz</span></span>
        </label>
        <select id="pih-autotp-criterio" title="Critério para escolher a melhor hunt">
          <option value="auto" ${cfg.criterio === 'auto' ? 'selected' : ''}>${criterioRotulos.auto}</option>
          <option value="xp" ${cfg.criterio === 'xp' ? 'selected' : ''}>${criterioRotulos.xp}</option>
          <option value="ouro" ${cfg.criterio === 'ouro' ? 'selected' : ''}>${criterioRotulos.ouro}</option>
          <option value="shiny" ${cfg.criterio === 'shiny' ? 'selected' : ''}>${criterioRotulos.shiny}</option>
        </select>
        <button type="button" class="pih-autotp-badge ${cfg.ligado ? 'on' : 'off'}" id="pih-autotp-badge-btn" title="Clique para alternar o Auto TP">
          ${cfg.ligado ? 'ATIVO' : 'DESLIGADO'}
        </button>
      </div>
      <div class="pih-autotp-info" id="pih-autotp-status">${statusTexto}</div>
    </div>`;
  }

  function ligarEventos(painel) {
    const alternar = (novoEstado) => {
      cfg.ligado = novoEstado;
      salvarCfg();
      if (!cfg.ligado) huntDesejada = null;
      atualizarUI();
      avaliar();
    };

    const chk = painel.querySelector('#pih-autotp-check');
    chk?.addEventListener('change', () => {
      alternar(chk.checked);
    });

    const badge = painel.querySelector('#pih-autotp-badge-btn');
    badge?.addEventListener('click', () => {
      alternar(!cfg.ligado);
    });

    const sel = painel.querySelector('#pih-autotp-criterio');
    sel?.addEventListener('change', () => {
      cfg.criterio = sel.value;
      salvarCfg();
      avaliar();
    });
  }

  // Notifica o Auto TP quando o /hunt termina um cálculo novo
  PIH.aoAtualizarCalculo = () => {
    avaliar();
  };

  PIH.autoTp = {
    cfg,
    avaliar,
    statusHtml,
    ligarEventos,
    obterMelhorHunt,
    get status() { return statusTexto; },
  };

})(globalThis);
