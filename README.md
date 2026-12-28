# Bellori · Estúdio de alfaiataria 2.5

Um ateliê de alfaiataria dos anos 1950 para explorar em terceira pessoa e dirigir pequenas cenas de vídeo. O protótipo tem um único salão 3D contínuo. Na vitrine, a luz da rua atravessa a bancada de corte. Do outro lado, duas poltronas formam um espaço para entrevistas.

## Abrir e jogar

Abra **dist/bellori.html** em uma janela do Chrome ou Edge no computador, com aceleração gráfica e WebGL 2. Depois de baixar o arquivo, você pode jogar offline. O teclado e o mouse dão acesso a todos os comandos. A primeira abertura pode demorar enquanto a GPU prepara os materiais.

| Comando | Ação |
| --- | --- |
| WASD e Shift | Caminhar e acelerar. A direção acompanha a câmera |
| Dois cliques no chão | Caminhar até um ponto livre |
| E | Sentar na poltrona mais próxima, cancelar o percurso ou levantar. Perto da bancada e da parede de ternos, abre o figurino |
| Clique na poltrona ou nos ternos | Escolher um assento ou abrir o figurino |
| V | Escolher paletó, camisa, calça, gravata e nó |
| Espaço | Mantenha pressionado para falar. Solte para silenciar |
| J | Configurar a marionete, a tecla de fala, o microfone e a gravação |
| X | Abrir poses, gestos, associações e ritmo |
| Shift + 1 a 6 | Disparar o gesto associado a cada atalho |
| Y | Executar os seis gestos em sequência |
| Z | Interromper o gesto ou a sequência com uma transição |
| G | Repetir o ajuste da gravata. Coloca a gravata vinho se estiver sem gravata |
| B | Ativar ou desativar o acompanhamento da lente com a cabeça quando ela está à frente |
| M | Abrir a direção de câmera, as posições em cena e a iluminação |
| Shift + M | Abrir Minhas câmeras |
| Shift + Enter | Salvar o enquadramento na próxima posição livre |
| Alt + 1 a 9 ou Num 1 a 9 | Usar um enquadramento salvo, inclusive durante a gravação |
| Shift + C | Alternar entre corte seco e transição suave para as próximas trocas |
| Shift + 7 | Montar uma sequência de câmeras |
| Shift + 8 | Iniciar, preparar, pausar ou retomar a sequência |
| Shift + 9 | Encerrar a sequência e manter a câmera no lugar |
| 1, 2, 3, 4, 5 | Salão, terceira pessoa, retrato, gravata e entrevista |
| 6 | Câmera livre. WASD desloca a câmera, Q desce e E sobe |
| 7 | Fixar o tripé e voltar a controlar o personagem |
| C | Próxima câmera |
| Arraste com o botão esquerdo | Girar em torno do personagem ou orientar a câmera livre |
| Arraste com o botão direito | Deslocar o enquadramento |
| Roda do mouse | Aproximar ou afastar. Em câmera livre e tripé, altera a lente |
| T | Percorrer a trajetória A → B |
| R | Iniciar ou parar a gravação |
| P | Baixar uma fotografia PNG do quadro atual |
| H, F, O | Alternar a interface, a tela cheia e o som ambiente, respectivamente |
| F1, Esc | Abrir a ajuda ou sair do painel. A ajuda também permite voltar à posição inicial |

## Ensaiar a caminhada e as mãos

Pressione **2** e ande com **WASD**. Ao acelerar com **Shift**, o personagem alonga a passada. Ao soltar, ele termina o passo e acomoda os pés. Para observar de perfil, use **6** para enquadrar o corpo inteiro, pressione **7** para fixar a câmera e dê dois cliques em um ponto livre do chão.

A caminhada combina aceleração, frenagem, transferência de peso, rotação dos ombros e balanço dos braços. A cada passada, um sapato permanece apoiado no piso enquanto o outro passa pela lateral. O pé rola do salto para a ponta. As mãos acompanham a passada com os dedos relaxados.

Para ver a pinça dos dedos, use **4** e depois **G**. O polegar e o indicador guiam as pontas da gravata. Experimente também **X → Estilo → Ajeitar lapelas** e **X → Apresentar → Medir largura**.

## Usar captura de movimento

Em **X → Captura de movimento**, escolha **Conversar**, **Responder** ou **Contar uma história**. São atuações de pessoas reais, transferidas para o esqueleto do personagem. Elas funcionam em pé, repetem com uma emenda suave e podem ser combinadas com a fala. Caminhar, sentar ou mexer na gravata pausa a captura. Um gesto ou **Z** a encerra.

**Importar arquivo BVH** aceita gravações com nomes de articulações no padrão CMU ou Mixamo. O arquivo fica só na memória e precisa ser importado de novo ao reabrir a página. Em gravações com deslocamento, o personagem atua no lugar e os pés podem deslizar. Rosto e dedos não vêm da captura.

## Gravar com várias câmeras

1. Monte um plano aberto com **1**. Quando a câmera parar, pressione **Shift + Enter** para salvar. Com a lista vazia, esse plano será a câmera 1.
2. Pressione **3** para ver o rosto, ajuste o ângulo com o mouse e espere a câmera parar. Use **Shift + Enter** para salvar a câmera 2.
3. Abra **Minhas câmeras** com **Shift + M**. Clique em **•••** para dar nomes como “Salão” e “Retrato”. O mesmo menu permite atualizar a posição ou excluir o plano. Clique na tecla ao lado da miniatura para escolher outro atalho, como **Shift + I**. **Esc** cancela a escolha. **Delete** remove a tecla personalizada. **Alt + número** continua disponível na fileira superior. Se outra câmera já usa a tecla, as duas trocam de atalho.
4. Escolha **Corte seco** para mudar de plano no quadro seguinte. A opção **Suave** movimenta a câmera até o destino e permite ajustar a duração de 0,2 a 8 segundos. O jogo começa com corte seco e sugere 1,2 segundo para o movimento suave. Faça um ensaio antes de gravar, pois o trajeto pode atravessar móveis.
5. Feche o painel com **Esc** e aperte **Alt + 1**. Use **H** para ocultar os controles e **R** para começar a gravar. Pressione **Alt + 2** para ir ao retrato. Use **Shift + C** e depois **Alt + 1** para voltar ao salão com o outro tipo de troca. **R** encerra e baixa o vídeo. Você pode falar e acionar gestos durante as trocas.

Há nove posições. Cada uma guarda a posição do tripé, a orientação, a lente, o desfoque e o ajuste de foco. O tripé continua no mesmo lugar quando o personagem anda. Com foco automático, a distância de foco acompanha o personagem. A miniatura mostra o momento em que o plano foi salvo. Mantenha a mesma proporção da janela para preservar a composição. Para mover a câmera livremente de novo, use **6**.

O navegador guarda os planos, os nomes, os atalhos e as preferências de troca no armazenamento local. Reabra o mesmo arquivo ou endereço no mesmo perfil do navegador. Se o armazenamento estiver bloqueado, os ajustes duram apenas até fechar ou recarregar a página.

## Dirigir um vídeo com trocas automáticas

Use **Shift + 7** ou vá a **M → Sequência**. Salve as câmeras antes com **Shift + Enter**. Cada clique em uma miniatura acrescenta uma etapa no fim da lista. A mesma câmera pode aparecer várias vezes, com tempos e transições diferentes. A lista comporta até 48 etapas, usando as nove câmeras disponíveis.

- **Em cena** define quantos segundos o plano fica parado. Digite de 0,5 a 600 e confirme com Enter ou clique fora. O valor inicial é 5 segundos.
- **Saída** define a passagem até a etapa seguinte. **Corte** troca de plano de imediato. **Suave** move a câmera por mais 0,2 a 8 segundos, além do tempo em cena. O tempo inicial vem da preferência de transição das câmeras salvas. Os controles de cada etapa são independentes de **Shift + C**.
- **Volta** aparece no último plano dos dois modos de repetição e controla a passagem para o início da lista.
- Use as setas para mudar a ordem. O **×** remove só aquela etapa. Se excluir uma câmera em **Minhas câmeras**, todas as etapas que a usam saem da lista após a confirmação.

### Dirigir gestos e poses por plano

Abra **Shift + 7** e selecione as miniaturas para montar a lista. Cada etapa tem sua própria atuação. Você pode usar a câmera do retrato duas vezes, com o personagem atento na primeira e pensativo na segunda.

1. Escolha a **Pose** de cada etapa. **Pose atual** usa a que você escolheu no painel **X**. A postura funciona em pé e nas duas poltronas.
2. Escolha um **Gesto**. **Padrão de fala** usa a configuração de gestos do painel **J**. **Sem gesto** mantém a pose e evita os gestos automáticos nessa etapa. Você continua podendo acionar gestos pelo teclado.
3. Ao escolher um dos 30 gestos, aparece o campo **Executar**. Selecione a opção desejada e prepare a sequência com **Shift + 8**. A câmera e a atuação do primeiro plano entram em cena juntas.
4. Para ajustar o tempo de mistura entre os movimentos, abra **X → Ritmo → Transição**. O valor inicial é de 0,76 s. Um corte seco de câmera mantém a suavidade dos gestos do personagem.

| Executar | Comportamento |
| --- | --- |
| Ao falar | O gesto acompanha a entrada do microfone. Em falas longas, ele se repete com pequenas pausas |
| Uma vez ao entrar | O gesto começa uma vez em cada passagem pelo plano, incluindo as voltas do loop |
| Repetir no plano | O personagem repete o gesto enquanto a etapa estiver em reprodução |

O modo **Loop ao falar** controla o tempo das câmeras. O campo **Executar** controla o gesto da etapa. Assim, você pode deixar as câmeras trocando em ritmo contínuo e reservar os gestos para quando houver voz. Se preferir que os dois esperem pela fala, combine **Loop ao falar** com **Ao falar**.

Quando você solta a tecla de fala em **Loop ao falar**, a câmera para, a pose permanece e as mãos voltam gradualmente ao repouso. Na retomada, o gesto continua da fase em que estava. Durante uma transição suave, a atuação do plano anterior continua até a câmera chegar ao próximo. Planos muito curtos podem interromper um gesto antes de ele terminar.

Se quiser improvisar, use um atalho de gesto. Ele tem prioridade sobre a atuação automática. **Z** interrompe o gesto programado até a próxima etapa. **Shift + 9** encerra a sequência e devolve a postura escolhida em **X**. Ao reordenar as etapas, as instruções de atuação acompanham cada uma. Alterar uma atribuição encerra a reprodução para edição. As sequências criadas na versão 2.3 usam **Pose atual** e **Padrão de fala** até você personalizá-las.

### Exemplo para uma entrevista

Salve uma vista geral do salão, um retrato e um plano lateral da poltrona. Adicione-os nessa ordem e selecione **Loop ao falar**.

| Etapa | Em cena | Pose | Gesto | Executar | Passagem seguinte |
| --- | --- | --- | --- | --- | --- |
| Salão | 5 s | Apresentador | Explicar | Ao falar | Suave de 1 s até o retrato |
| Retrato | 10 s | Braços cruzados | Concordar | Uma vez ao entrar | Corte para a lateral |
| Lateral | 4 s | Atento | Enfatizar | Ao falar | Volta suave de 2 s ao salão |

Cada volta tem 22 segundos de reprodução. O tempo de espera pela voz fica fora dessa conta. A barra dourada mostra o progresso e os trechos hachurados indicam movimento. Antes de gravar, confira se o caminho fica livre de móveis.

### Controlar a reprodução

| Modo | O que acontece ao pressionar Shift + 8 |
| --- | --- |
| Uma vez | Começa no primeiro plano e termina no último |
| Loop | Repete a lista até você pausar ou parar |
| Loop ao falar | Posiciona a câmera no primeiro plano e aguarda a sua voz |

**Shift + 8** também pausa e retoma a sequência. **Shift + 9** encerra a reprodução e mantém a imagem atual. O próximo início volta ao primeiro plano. Mudar uma etapa, trocar de modo ou assumir a câmera com um atalho, arraste ou zoom encerra a automação. Você pode continuar o vídeo, a fala e os gestos normalmente.

Em **Loop ao falar**, clique em **Preparar** ou use **Shift + 8** uma vez. Segure **Espaço** ou a tecla de fala configurada em **J** e fale. O primeiro uso do microfone pode pedir permissão. Ao soltar, tanto a contagem como o movimento param no mesmo instante. Segure de novo e fale para continuar, inclusive no meio de uma transição. Se permanecer em silêncio com a tecla pressionada, o sistema tolera uma pausa curta para respirar antes de congelar a câmera. Ele usa o nível do áudio. Ruído de fundo também pode fazê-lo avançar. Ajuste a sensibilidade em **J**. A simulação de fala sem microfone não aciona o loop.

Para gravar sua voz, vá a **J**, prepare o microfone e ative **Incluir minha voz** antes de pressionar **R**. O microfone pode controlar a sequência mesmo com essa opção desligada. A reprodução e a gravação são independentes. A tecla **H** oculta a interface e mantém os atalhos. O vídeo exportado não inclui os menus.

A lista, os tempos e o modo escolhido ficam salvos junto das câmeras no mesmo navegador e endereço, se o armazenamento estiver disponível. Ao reabrir a página, prepare a sequência novamente. A gravação e a captura do microfone não começam sozinhas.

## Gravar uma fala

1. Pressione **M** e escolha **Entrevista à noite**. O personagem se senta na segunda poltrona, cruza as pernas e adota a postura de apresentador. Use **3** para um retrato ou **5** para incluir o ambiente.
2. **Segure Espaço** para falar, mesmo com os controles ocultos. O jogo pede permissão ao navegador na primeira vez que precisar do microfone. Se você soltar antes de conceder o acesso, segure novamente para falar. A tecla funciona durante os gestos e a gravação.
3. **Solte Espaço** para silenciar o microfone e deixar a boca voltar ao repouso. Ao sair da janela ou trocar de aba, o jogo também silencia a entrada. Voltar à aba exige outro toque. Enquanto espera pela próxima fala, o dispositivo pode continuar conectado, com a trilha de áudio desativada.
4. Em **J**, clique na tecla ao lado de **Tecla de fala** e pressione uma nova tecla se preferir. Para preparar a entrada antes da primeira fala, clique em **Preparar microfone**. O medidor acompanha a entrada enquanto você fala. Ajuste a sensibilidade se necessário. Antes de conectar, **Ensaiar sem microfone** demonstra a animação sem pedir acesso.
5. Para incluir áudio na gravação, conecte o microfone e marque **Incluir minha voz** antes de começar. A opção vem desmarcada. Feche o painel com Esc. Pressione **R** para começar e **R** novamente para baixar o vídeo. Entre as falas, a imagem continua e o áudio fica em silêncio.
6. Para liberar o dispositivo, abra **J** e escolha **Desconectar microfone**. Desconectar durante uma gravação com voz encerra e salva o vídeo. Encerrar apenas o vídeo mantém o modo de fala pronto.

O movimento da boca é uma aproximação a partir do volume e das frequências do áudio. Não identifica palavras ou fonemas. Quando a tecla está pressionada, som ambiente e outras vozes também podem movimentar a boca.

A captura e a análise de áudio acontecem no navegador. A voz não é enviada a um serviço externo e o som do microfone não volta aos alto-falantes. O jogo não pede acesso à câmera do computador. Se a permissão for negada, revise a configuração de microfone do site, reabra o arquivo em uma aba do navegador ou use o ensaio. Para hospedar o projeto em rede, use HTTPS. Para servir a pasta local com Python, abra o terminal na raiz do projeto, execute `python -m http.server 8080 --bind 127.0.0.1 --directory dist` e acesse [localhost](http://localhost:8080/bellori.html).

## Atalhos dos 30 gestos

Os atalhos funcionam mesmo com os menus fechados. É possível manter a tecla de fala pressionada e acionar um gesto ao mesmo tempo.

| Tecla | Gesto | Tecla | Gesto |
| --- | --- | --- | --- |
| U | Explicar | I | Apresentar |
| K | Apontar | L | Cumprimentar |
| N | Enfatizar | 8 | Comparar |
| 9 | Acalmar | 0 | Refletir |
| ↑ | Ver as horas | → | Concordar |
| ← | Discordar | ↓ | Sorrir |
| − | Ajustar punho | = | Tamborilar |
| Shift + vírgula | Agradecer | Shift + ponto | Convidar |
| Shift + [ | Ajeitar lapelas | Shift + ] | Alisar paletó |
| Shift + ↑ | Ter uma ideia | Shift + ↓ | Pedir pausa |
| Shift + − | Medir largura | Shift + = | Medir altura |
| Shift + → | Indicar à direita | Shift + ← | Indicar à esquerda |
| Shift + ponto e vírgula | Questionar | Shift + apóstrofo | Pedir silêncio |
| Shift + acento grave | Surpreender-se | Shift + barra invertida | Traçar uma linha |
| Shift + Num + | Aplaudir | Shift + Num − | Concluir |

A direção dos gestos corresponde à direita e à esquerda do personagem. O símbolo ⇧ no painel representa Shift. As teclas de pontuação seguem as posições físicas do teclado americano. Em um teclado ABNT2 os símbolos impressos podem ser diferentes. Se preferir, associe os gestos aos favoritos em **Shift + 1 a 6**.

Use a fileira superior para os números, menos e igual. Em **X**, role até **Gestos e teclas**. Clique no nome para executar o gesto. Clique na tecla ao lado para mudá-la e pressione a nova tecla. **Esc** cancela a alteração. Você também pode escolher uma tecla do teclado numérico ou de pontuação disponível.

Se dois gestos usarem a mesma tecla, eles trocam de lugar. Para liberar a tecla de fala, altere-a primeiro em **J**. As teclas de movimento, câmera e comandos do jogo estão reservadas. **Restaurar teclas de gestos e fala** recupera os atalhos da tabela e Espaço, mantendo os seis favoritos. O navegador guarda as alterações quando o armazenamento local está disponível.

## Poses, gestos e associações

Abra **X** e escolha uma das 18 posturas. Ela funciona como base entre movimentos. Use os filtros para reunir as opções por intenção. **Todos** mostra a lista completa. Os filtros só alteram a lista exibida no painel. As sequências, o microfone e os favoritos continuam oferecendo o repertório completo.

| Filtro | Posturas |
| --- | --- |
| Apresentar | Natural, Apresentador, Dedos em torre, Três quartos, Braços abertos, Orador |
| Conversar | Mãos unidas, Pensativo, À vontade, Atento, Mão no peito, À escuta, Relaxado |
| Estilo | Braços cruzados, Confiante, Mãos nas lapelas, Mãos na cintura, Formal |

Na poltrona, **À vontade**, **Apresentador**, **Dedos em torre** e **Relaxado** cruzam as pernas. Para um plano de entrevista, experimente **Dedos em torre** e o gesto **Concluir**. Num plano mais aberto use **Orador** com **Medir largura**.

- Os gestos adaptam o alcance à postura em pé ou sentada. Durante a fala, o rodízio automático varia conforme a posição. Pressionar outro gesto durante uma ação inicia uma transição gradual.
- Em **Ao sentar**, associe um gesto à chegada à poltrona. Em **J**, habilite **Gestos ao falar** para variar os movimentos ou selecione um gesto específico em **Ao falar**. Um comando manual tem prioridade. Para gesticular só por comando, desligue essa opção.
- Role o painel de **X** até **Sequência e atalhos**. Selecione um gesto para cada posição de 1 a 6. Use **Shift + número** para uma ação isolada ou **Y** para a sequência. **Repetir** mantém um gesto ou a sequência em ciclo. **Z** para o movimento atual. Se a fala automática estiver ativa, ela pode voltar após uma pausa.
- **Ritmo** controla a velocidade e a duração das transições. O navegador guarda os seis atalhos, as associações, a velocidade e a transição se o armazenamento local estiver disponível. A animação cede espaço à caminhada e à prova de roupas.
- Em **V**, uma nova opção escolhida durante um ajuste entra na fila. A escolha mais recente substitui a anterior da fila. Assim o personagem pode concluir o movimento em andamento antes de iniciar a próxima troca.

## Direção de cena

**Cenas prontas.** Em **M**, escolha **Prova ao entardecer** para voltar ao salão e ajustar a gravata diante dos expositores ou **Entrevista à noite** para gravar na poltrona. As duas configurações preservam seu figurino. Se estiver sem gravata, a primeira cena só posiciona o personagem.

**Uma prova de terno na vitrine.** Em M, selecione Vitrine e espere o personagem chegar. Em V, experimente o paletó de linho, a camisa branca e a gravata regimental. Use o nó meio Windsor. Feche o painel e use 4 para ver o colarinho. Comece a gravar com R, pressione G e espere o personagem baixar as mãos. Pressione R novamente para baixar a tomada.

**Uma entrevista à noite.** Em M, escolha Noite e depois Poltrona II. O personagem caminha, vira e se senta. O plano 5 inclui o abajur, a mesa e a poltrona. Pressione 3 para o rosto. No painel, ajuste a posição da luz principal e o desfoque. Use B para alternar o olhar natural e o olhar em direção à lente. Há movimento de respiração e das pálpebras. Segure Espaço para falar.

**Uma passagem de câmera.** Mantenha o personagem parado. Em M, ajuste o primeiro enquadramento e salve A. Escolha outra posição próxima, aguarde a transição e salve B. Ajuste a duração. Feche o painel, aperte R e depois T. A interpolação move a câmera em linha reta no espaço e suaviza a orientação e a lente. Ao chegar, a câmera fica no tripé. Prefira duas posições do mesmo lado do personagem para evitar atravessar móveis ou o próprio corpo. A e B ficam disponíveis enquanto a página estiver aberta.

**Uma entrada em cena.** Posicione a câmera com 6, fixe-a com 7 e mova o personagem com WASD ou dois cliques. O tripé também mantém o plano quando o personagem se senta. Para voltar ao acompanhamento, use 1 ou 2.

## Gravação e desempenho

- O vídeo é gravado localmente a partir da cena 3D, sem botões ou menus. A voz entra somente se habilitada antes da tomada. O áudio ambiente do jogo não entra no arquivo. A gravação pede até 30 quadros por segundo. O desempenho real depende da GPU, da resolução e do codificador. O navegador escolhe entre WebM e MP4 conforme o suporte disponível.
- Use a proporção da janela desejada antes de gravar. Para um plano horizontal de 16 por 9, use uma janela de conteúdo de 1920 × 1080 ou 1280 × 720. A captura segue a resolução de renderização, limitada a 2560 × 1600 sem alterar a proporção.
- Feche o painel para conferir a composição final. Os painéis liberam espaço para o personagem durante a edição. Durante uma gravação, abrir um painel mantém o enquadramento do vídeo. Evite redimensionar a janela durante uma tomada. Pressione R para finalizar antes de fechar a página.
- A opção Leve reduz a resolução e desliga a amostragem múltipla. Em uma GPU mais lenta, zere o desfoque e desative partículas e feixes. A renderização por software pode ficar lenta.
- O som ambiente opcional inclui passos, ruído de fundo e tecido. Use O para alternar o som do salão. Se preferir um gravador externo, oculte os controles com H.
- Salvar traje guarda uma composição no navegador quando o armazenamento local está disponível. Em janelas com restrições, ela fica apenas na sessão.

## Conceitos e escopo

As duas imagens da pasta conceitos são estudos de direção de arte gerados para o projeto. A bancada, o acabamento em nogueira e a vitrine vêm da primeira referência. A segunda orientou a composição dos três manequins no fundo. A terceira sugeriu o retrato emoldurado e o expositor de ternos. O couro capitonê, a mesa redonda, o tapete e o abajur se inspiram na quarta.

A cena do navegador usa geometria 3D em tempo real, com um personagem original e texturas próprias. O resultado é mais estilizado do que os estudos fotográficos. A vista da rua é uma imagem em profundidade, sem tráfego navegável. As roupas são malhas e materiais com variações de corte. A troca acontece durante gestos animados. A gravata solta acompanha os pontos de contato dos dedos. As duas pontas se movimentam, cruzam e se recolhem enquanto uma malha específica forma o acabamento de cada nó. O cabelo, a movimentação da boca e o interior da boca são modelados em 3D. As fotos em cenas-3d mostram a renderização do jogo. Não há simulação completa de tecido, retirada física de cada peça do cabide. A captura de movimento cobre o corpo, sem rosto nem dedos. As mãos e as peças podem se cruzar em determinados ângulos.

## Alterar o projeto

Use Node.js 22 ou mais recente e npm. A compilação empacota o código, as fontes, as imagens, a malha facial e os avisos de licença em um HTML único. A execução do jogo não exige servidor.

```bash
npm ci
npm run check
npm run build
npm test
```

O teste padrão verifica a flexão dos dedos, a simetria da pinça, o apoio dos sapatos a 30, 60 e 144 Hz, o HTML offline, os deslocamentos, os dois assentos, o tripé, a câmera livre, as nove posições salvas, os cortes, a duração e a interrupção das transições de câmera, as transições dos membros, os atalhos, as associações, a análise da voz e o fechamento dos lábios nas pausas. Para incluir o teste de integração no navegador, defina a variável de ambiente CHROMIUM com o caminho completo de um executável compatível com Chromium antes de executar npm test. Para conferir a fala e a gravação com áudio sintético local, mantenha essa variável e rode `npm run test:voice` depois de compilar o HTML. O teste substitui a entrada do navegador sem usar o microfone físico.

O comando `npm test` também verifica a continuidade da atuação em pé e sentada, as pausas, a repetição, a prioridade dos gestos manuais e a leitura das câmeras e sequências anteriores. Para testar a sequência no Chromium com uma entrada sintética, configure a mesma variável CHROMIUM e execute `npm run test:sequence` depois da compilação. Esse teste também verifica o download e a decodificação do vídeo.

| Arquivo | Responsabilidade |
| --- | --- |
| src/main.ts | Entrada, comandos, ações, figurino e ciclo de atualização |
| src/actor.ts | Modelagem de corpo e trajes, membros articulados, caminhada e gestos |
| src/hand.ts | Palma, polegar, dedos, unhas e contato com o tecido |
| src/gait.ts | Apoio dos sapatos, passo, rotação dos pés, quadris e contrapeso |
| src/head.ts e src/hair.ts | Anatomia da testa, pele, pálpebras e penteado com risca lateral e nuca curta |
| src/speech.ts | Deformação de lábios, mandíbula e sobrancelhas, dentes e interior da boca |
| src/bindings.ts | Mapeamento e persistência das teclas de fala e dos 30 gestos |
| src/puppet.ts | Permissão de entrada, medição de frequência e nível, ensaio e controle da fala |
| src/performance.ts | Postura, gestos, transições, lista de ações e associações |
| src/salon.ts e src/salonTextures.ts | Arquitetura, marcenaria, expositores e materiais |
| src/props.ts | Poltronas, manequins, máquina de costura, abajures e objetos |
| src/movement.ts | Obstáculos, busca de percurso e transição de assento |
| src/camera.ts | Lentes, órbita, tripé, trajetória entre A e B e transições entre planos |
| src/sequence.ts | Montagem, atuação por plano, duração, transições e repetição por fala |
| src/cameraControls.ts | Atalhos, edição e troca de câmeras |
| src/memories.ts | Validação e armazenamento de posições, miniaturas, teclas e preferências |
| src/film.ts | Luz, sonda de reflexos, partículas, sombra, profundidade de campo e gradação de cor |
| src/atmosphere.ts | Luz volumétrica, oclusão de ambiente (GTAO) e bloom em seis escalas |
| src/pbr.ts | Mapas de relevo e rugosidade, triplanar, dispersão na pele e paralaxe dos reflexos |
| src/skeleton.ts | Pelve, coluna, clavículas, punhos e dedos dos pés |
| src/mocap.ts e tools/bake-mocap.mjs | Leitura de BVH, adaptação ao personagem e conversão dos clipes incluídos |
| src/capture.ts | Captação de vídeo, fotografia e efeitos sonoros locais |
| src/ui.ts, src/page.html e src/style.css | Painéis, atalhos e apresentação |
| build.mjs, test.mjs e test-motion.mjs | Geração do arquivo único, integração, marcha e articulação das mãos |
| test-timeline.mjs, test-acting.mjs, test-sequence.mjs e test-voice.mjs | Testes de tempo, atuação, gravação e controle pela voz |

## Créditos técnicos

- Three.js e módulos de exemplos, incluindo RoomEnvironment e BufferGeometryUtils. A distribuição inclui a licença MIT em licenses/Three.txt.
- O arquivo assets/head.json adapta os vértices e as faces do [modelo facial canônico do MediaPipe](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj). O projeto converte os índices para JSON, usa coordenadas de textura do rosto fictício, altera as proporções e acrescenta cabelo, nuca e orelhas. Licença Apache 2.0 incluída em licenses/MediaPipe.txt. O reconhecimento de pontos foi usado só na preparação do modelo. O jogo não usa webcam nem reconhecimento facial em tempo de execução.
- As capturas em assets/mocap.json vêm dos clipes 18_08, 19_08 e 26_05 da CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), criada com apoio da NSF EIA-0196217. Condições de uso em licenses/CMU-mocap.txt.
- Cormorant Garamond e Manrope via Fontsource. As licenças acompanham o projeto.
- Os estudos de cenário, o retrato usado como textura facial e a rua foram gerados para esta produção. Não há modelos, personagens ou arquivos extraídos de jogos comerciais.
