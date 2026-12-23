# Jogalo Reborn

Uma reconstrução do portal Jogalo (jogalo.com), preservando sua identidade visual original, seu catálogo de jogos e a experiência clássica do site.

O projeto traz de volta a experiência do Jogalo em uma versão moderna, com suporte a jogos Flash através do Ruffle, sem depender do Adobe Flash Player.

2.489 jogos · 84 canais · 1.929 Flash · 560 HTML5



# Sobre o projeto

O Jogalo Reborn busca preservar a experiência do portal original, mantendo sua aparência, organização e catálogo de jogos, enquanto adapta sua estrutura para os navegadores e dispositivos atuais.

Funcionalidades

Catálogo com 2.489 jogos.

84 canais organizados por categorias.

Suporte a jogos Flash através do Ruffle.

Compatibilidade com jogos HTML5.

Busca com sugestões instantâneas.

Sistema de favoritos e histórico.

Modo de tela cheia.

Interface responsiva.

Suporte offline para jogos disponíveis localmente.

Versões para navegador, Windows e Android.

Compatibilidade

Navegador: acesso direto ao portal.

Windows: aplicativo desktop independente.

Android: aplicativo adaptado para dispositivos móveis.

# Jogos offline

O projeto inclui um pacote inicial com 105 jogos, permitindo jogar parte do catálogo sem conexão com a internet.

Os demais jogos Flash podem ser carregados e armazenados localmente. Jogos HTML5 dependem dos serviços dos seus respectivos provedores.

Preservação

O Jogalo Reborn é um projeto independente de preservação digital, desenvolvido para manter viva a experiência de um portal clássico de jogos.

Os jogos e conteúdos pertencem aos seus respectivos autores e proprietários.

# Controles virtuais no Android

Dos 2.489 jogos do catálogo, 1.303 dependem de teclado. No celular eles recebem controles na tela automaticamente; os 839 jogos de mouse/toque continuam sem overlay e no desktop nada muda.

O mapeamento é por jogo: data/controls-map.json guarda o arquétipo de controles e as teclas reais de cada um (D-pad, botões de ação, dois pads para 2 jogadores, grade de atalhos, teclado de texto).

No Flash (Ruffle) e nos jogos HTML5 da mesma origem as teclas entram como eventos de teclado no player. Nos jogos HTML5 de outras origens, que rodam em iframe de terceiros, a tecla é entregue pelo próprio WebView (dispatchKeyEvent), o mesmo caminho de um teclado físico.

Os controles podem ser ocultados pelo botão no canto da tela e a preferência fica salva no aparelho.

# Créditos

Jogalo: portal original que inspirou o projeto.

Ruffle: tecnologia utilizada para executar jogos Flash.
