# /hunt for PokeIdle + Auto TP

> **Feito por um fã de PokeIdle!**

Extensão para **PokeIdle** que calcula as melhores hunts em tempo real (**XP/h**, **Ouro/h**, **Shiny/h** e **Fragmento/h**) usando os dados do próprio jogo, com **Auto TP** inteligente integrado para teleportar automaticamente para a melhor rota.

---

## 🐛 Problemas ou Ideias?

Se encontrar algum bug, problema ou tiver alguma sugestão/ideia de melhoria, abra uma issue na aba **[Issues](https://github.com/LucasY4N/pokeidle-hunt-autotp/issues)** deste repositório!

---

## 👏 Créditos

- **`/hunt for PokeIdle`**: **made by Liang** — criador original do motor de cálculo, interface do `/hunt`, verificação de Prey e painel Shiny WishList (o botão **Apoie o dev!** com QR Code/Pix original do Liang foi mantido intacto na extensão).
- **AutoHunt (Zennex)**: **made by Zennex** — algumas referências do AutoHunt do Zennex foram utilizadas para entender a mecânica do teleporte e decidir implementar esta extensão integrada ao `/hunt`.
- **Auto TP**: **made by: Shaz** — módulo de teleporte automático integrado à interface do `/hunt`.

---

## 🎯 Principais Recursos

1. **Ranking Inteligente (`/hunt`)**:
   - Analisa dano, efetividade, tempo para abater (TTK), risco de morte e estimativas reais de **XP/h**, **Ouro/h**, **Shiny/h** e **Fragmento de Ovo Shiny/h**.
   - Filtro por hunts liberadas e por região, além de destaque para o **Prey do dia** e **Shiny WishList**.

2. **Auto TP (`made by: Shaz`)**:
   - Alternador rápido na própria interface do `/hunt` para ativar ou desativar o teleporte automático.
   - Escolha do critério de busca: seguir a aba ativa do `/hunt`, **XP/h**, **Ouro/h** ou **Shiny/h**.
   - Respeita cooldown de entrada na hunt, trava de combate do servidor e pausa automaticamente em áreas especiais (Centro Pokémon, Safari, Casa, Boss).

---

## ⬇️ Download Direto

Baixe a versão pronta para instalar no navegador na aba **[Releases](https://github.com/LucasY4N/pokeidle-hunt-autotp/releases/latest)** ou clique diretamente abaixo:

- **[Baixar `pokeidle-hunt-autotp-v1.0.24.zip`](https://github.com/LucasY4N/pokeidle-hunt-autotp/releases/latest/download/pokeidle-hunt-autotp-v1.0.24.zip)**

---

## 📦 Como Instalar no Navegador (Chrome / Edge / Opera / Brave)

1. Baixe e extraia o arquivo `.zip` acima (ou clone este repositório).
2. Abra seu navegador e acesse `chrome://extensions/`.
3. No canto superior direito, ative o **"Modo do desenvolvedor"**.
4. Clique em **"Carregar sem compactação"** (*Load unpacked*).
5. Selecione a pasta extraída da extensão (onde está o `manifest.json`).
6. Acesse ou recarregue o jogo em [https://pokeidle.io/](https://pokeidle.io/).
7. O botão **/hunt** aparecerá acima do seu Pokémon no painel **"Em campo"**.
