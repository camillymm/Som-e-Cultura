/* ===================== CONFIGURAÇÃO DA API ===================== */
const API_BASE = '/api';

async function apiGet(path){
  try{
    const res = await fetch(`${API_BASE}${path}`);
    if(!res.ok) throw new Error('Resposta não OK: ' + res.status);
    return await res.json();
  }catch(e){
    console.error('Erro ao buscar dados da API:', e);
    return null;
  }
}
async function apiPost(path, body){
  try{
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body)
    });
    if(!res.ok) throw new Error('Resposta não OK: ' + res.status);
    return await res.json();
  }catch(e){
    console.error('Erro ao enviar dados para a API:', e);
    return null;
  }
}

/* Requisição para as rotas de conta: devolve {ok, status, data} (com a mensagem de erro do servidor) */
async function authRequest(method, path, body){
  try{
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? {'Content-Type':'application/json'} : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let data = {};
    try{ data = await res.json(); }catch(e){}
    return {ok: res.ok, status: res.status, data};
  }catch(e){
    return {ok:false, status:0, data:{error:'Não foi possível falar com o servidor. Tente de novo.'}};
  }
}

/* Usuário logado (null = visitante). Preenchido por initAuth() */
let currentUser = null;

/* Votos atuais deste navegador/conta: {artista:{name,sub}, musica:{name,sub}} */
let votosAtuais = {};

/* ===================== DADOS DA SEMANA (editáveis) ===================== */
const TOP_ARTISTAS = [
  {name:"Froid", sub:"Hip-hop", bio:"Renato Alves Menezes Barreto, o Froid, nasceu em Belo Horizonte (MG) em 1993 e começou a carreira em Brasília no grupo Um Barril de Rap, ao lado de Sampa e Yank, ganhando notoriedade nas batalhas de rima da capital. Solo desde 2017, transita entre rap, trap e batidas mais melódicas, com letras que misturam crítica social e reflexão pessoal — traço marcante desde o hit \"Pseudosocial\". Tem certificações de ouro e platina com singles como \"SK8 do Matheus\" e \"Lamentável, pt. III\"."},
  {name:"Tyler, The Creator", sub:"Hip-hop", bio:"Tyler Gregory Okonma nasceu em Los Angeles em 1991 e fundou o coletivo Odd Future no fim dos anos 2000, que também revelou Frank Ocean e Earl Sweatshirt. Começou com um rap cru e provocador em discos como \"Goblin\" e evoluiu para produções mais sofisticadas, somando jazz, funk e soul em álbuns como \"Flower Boy\", \"IGOR\" e \"Call Me If You Get Lost\" — este último vencedor do Grammy de Melhor Álbum de Rap."},
  {name:"Fleetwood Mac", sub:"Rock/Pop Rock",bio:"Fleetwood Mac é uma das bandas de rock mais influentes e bem-sucedidas da história da música. Formada em Londres em 1967, o grupo passou por profundas transformações musicais e formações de integrantes, evoluindo do blues rock britânico até se tornar um fenômeno global do pop-rock."},
  {name:"Milton Nascimento", sub:"MPB", bio:"Milton Nascimento (nascido em 26 de outubro de 1942), apelidado de Bituca, é um dos maiores cantores, compositores e multi-instrumentistas da história da Música Popular Brasileira (MPB). Reconhecido mundialmente por sua extensão vocal única, falsete cristalino e profundidade emocional, sua obra mistura ritmos tradicionais de Minas Gerais, samba, pop, rock progressivo, jazz e música erudita."},
  {name:"Rita Lee", sub:"Rock / MPB", bio:"Rita Lee Jones nasceu em São Paulo em 1947 e começou nos anos 1960 no grupo Os Mutantes, um dos pilares da Tropicália. Depois formou a banda Tutti Frutti e seguiu em carreira solo, misturando rock, pop e humor irreverente. Clássicos como \"Ovelha Negra\", \"Mania de Você\" e \"Lança Perfume\" a consagraram como a rainha do rock brasileiro."},
];
const ARTISTAS_SPOTIFY = {
  "Froid": "https://open.spotify.com/intl-pt/artist/45Yz90pqjzEdJzpEQg1eII",
  "Tyler, The Creator": "https://open.spotify.com/intl-pt/artist/4V8LLVI7PbaPR0K2TGSxFF",
  "Fleetwood Mac": "https://open.spotify.com/intl-pt/artist/08GQAI4eElDnROBrJRGE0X",
  "Milton Nascimento": "https://open.spotify.com/intl-pt/artist/3Bnq7jiU506HcPjRgQ43TM",
  "Rita Lee": "https://open.spotify.com/intl-pt/artist/7dnT2FUXhjirperXaH22IJ",
};
const TOP_MUSICAS = [
  {title:"Pq homem n chora?", sub:"Froid", spotify:"https://open.spotify.com/intl-pt/track/1XOMyfTZ9Dj2Vee95e6lP5", bio:"\"Pq homem n chora?\" é uma faixa do rapper Froid. Fiel ao estilo confessional, poético e cheio de contrastes do artista, a música mistura vulnerabilidade afetiva, conflitos de relacionamento e uma crítica direta às cobranças sociais sobre a masculinidade."},
  {title:"MASSA", sub:"Tyler, The Creator", spotify:"https://open.spotify.com/intl-pt/track/3lqIHMPvL6ef6t2xKD8ZVH", bio:"\"MASSA\" é uma faixa de Tyler, The Creator, lançada em 2021 no álbum Call Me If You Get Lost. Mais do que uma música sobre sucesso ou ostentação, ela funciona como um balanço íntimo e cronológico da própria trajetória do artista — do início difícil e caótico até a independência, a liberdade criativa e o peso de viver sob os holofotes."},
  {title:"Rhiannon", sub:"Fleetwood Mac", spotify:"https://open.spotify.com/intl-pt/track/05oETzWbd4SI33qK2gbJfR", bio:"\"Rhiannon\" lançada no álbum Fleetwood Mac (1975) e escrita por Stevie Nicks, é um dos maiores clássicos da banda. A música combina um rock leve e misterioso com uma narrativa fascinante sobre liberdade, espiritualidade e independência."},
  {title:"Para Lennon e McCartney", sub:"Milton Nascimento", spotify:"https://open.spotify.com/intl-pt/track/4Hr5VM6DtRAy8eD3bqNb0o", bio:"Lançada por Milton Nascimento em 1970 e composta por Lô Borges, Márcio Borges e Fernando Brant, \"Para Lennon e McCartney\" é uma homenagem em forma de \"carta musical\" aos Beatles que mistura o pop/rock britânico com ritmos brasileiros para afirmar a identidade cultural e política da juventude sul-americana em plena ditadura militar, servindo como o embrião sonoro que deu origem ao histórico movimento Clube da Esquina."},
  {title:"Lança Perfume", sub:"Rita Lee", spotify:"https://open.spotify.com/intl-pt/track/0rAX31FT5w3ZQbQMUSkxy8", bio:"Lançada em 1980 por Rita Lee em parceria com Roberto de Carvalho, \"Lança Perfume\" é o maior sucesso de sua carreira e um marco da música pop brasileira. Misturando disco music e pop rock, a canção usou o famoso inalante de carnaval como metáfora irreverente e bem-humorada para falar sobre desejo, liberdade sexual e empoderamento feminino — driblando a censura da ditadura militar e estourando nas paradas do Brasil e do mundo."},
];
const ALBUNS = [
  {title:"Abbey Road", artist:"The Beatles", year:"1969", genre:"Rock", why:"Último álbum gravado pela banda; consagrou o medley do lado B.", grad:"linear-gradient(135deg,#1c2440,#0b0f1c)", img:"", spotify:"https://open.spotify.com/album/2Pqkn9Dq2DFtdfkKAeqgMd"},
  {title:"The Dark Side of the Moon", artist:"Pink Floyd", year:"1973", genre:"Rock", why:"741 semanas nas paradas americanas — um recorde.", grad:"linear-gradient(135deg,#232c47,#12141c)", img:"", spotify:"https://open.spotify.com/intl-pt/album/4LH4d3cOWNNsVw41Gqt2kv"},
  {title:"Clube da Esquina", artist:"Milton Nascimento & Lô Borges", year:"1972", genre:"MPB", why:"Marco da MPB mineira e da fusão entre pop e erudito.", grad:"linear-gradient(135deg,#141b30,#060910)", img:"", spotify:"https://open.spotify.com/intl-pt/album/5risYG7klZCSLMNxB9dZhf"},
  {title:"What's Going On", artist:"Marvin Gaye", year:"1971", genre:"Soul", why:"Soul engajado que redefiniu o que um álbum podia dizer.", grad:"linear-gradient(135deg,#1c2440,#232c47)", img:"", spotify:"https://open.spotify.com/intl-pt/album/2v6ANhWhZBUKkg6pJJBs3B"},
  {title:"Thriller", artist:"Michael Jackson", year:"1982", genre:"Pop", why:"O álbum mais vendido da história, com 7 hits no top 10.", grad:"linear-gradient(135deg,#0b0f1c,#1c2440)", img:"", spotify:"https://open.spotify.com/intl-pt/album/2ANVost0y2y52ema1E9xAZ"},
  {title:"Dois", artist:"Legião Urbana", year:"1986", genre:"Rock", why:"Retrato definitivo do rock brasileiro dos anos 80.", grad:"linear-gradient(135deg,#12141c,#232c47)", img:"", spotify:"https://open.spotify.com/intl-pt/album/4OCJTpOLqSgysGY4yBCGhn"},
  {title:"Sobrevivendo no Inferno", artist:"Racionais MC's", year:"1997", genre:"Rap", why:"Marco absoluto do rap nacional e da crítica social.", grad:"linear-gradient(135deg,#060910,#141b30)", img:"", spotify:"https://open.spotify.com/intl-pt/album/1UzrzuOmZfBgXyS3pgKD10"},
  {title:"To Pimp a Butterfly", artist:"Kendrick Lamar", year:"2015", genre:"Rap", why:"Fusão de jazz, funk e rap que redefiniu o hip-hop moderno.", grad:"linear-gradient(135deg,#232c47,#0b0f1c)", img:"", spotify:"https://open.spotify.com/intl-pt/album/7ycBtnsMtyVbbwTfJwRjSP"},
  {title:"Elis & Tom", artist:"Elis Regina & Tom Jobim", year:"1974", genre:"MPB", why:"Encontro histórico entre duas vozes centrais da MPB.", grad:"linear-gradient(135deg,#141b30,#1c2440)", img:"", spotify:"https://open.spotify.com/intl-pt/album/3SE9n6EaVOJ81KA1KPLUWS"},
  {title:"Nevermind", artist:"Nirvana", year:"1991", genre:"Rock", why:"Levou o grunge ao mainstream e mudou o rock dos anos 90.", grad:"linear-gradient(135deg,#0b0f1c,#232c47)", img:"", spotify:"https://open.spotify.com/intl-pt/album/2UJcKiJxNryhL050F5Z1Fk"},
];
const SPOTIFY_PLAYLIST_EMBED_URL = "https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M?utm_source=generator&theme=0";
const EFEMERIDES = [
  {dia:"02-09", titulo:"Beatlemania nos EUA (1964)", texto:"Em 9 de fevereiro de 1964, os Beatles se apresentaram pela primeira vez no Ed Sullivan Show, para mais de 70 milhões de telespectadores — o pontapé da invasão britânica nos EUA."},
  {dia:"08-01", titulo:"Nasce a MTV (1981)", texto:"O canal estreou em 1º de agosto de 1981 com o clipe \"Video Killed the Radio Star\", do The Buggles, mudando para sempre a forma de consumir música."},
  {dia:"08-15", titulo:"Começa o Woodstock (1969)", texto:"Em 15 de agosto de 1969, o festival Woodstock começou em Bethel, Nova York, reunindo cerca de 400 mil pessoas e se tornando símbolo de uma geração."},
  {dia:"08-16", titulo:"Morre Elvis Presley (1977)", texto:"Em 16 de agosto de 1977, morreu Elvis Presley, o \"Rei do Rock\", aos 42 anos, em Graceland."},
  {dia:"09-18", titulo:"Morre Jimi Hendrix (1970)", texto:"Em 18 de setembro de 1970, o mundo perdeu um de seus maiores guitarristas, Jimi Hendrix, aos 27 anos."},
  {dia:"09-24", titulo:"Nevermind é lançado (1991)", texto:"Em 24 de setembro de 1991, o Nirvana lançou \"Nevermind\", álbum que levou o grunge ao mainstream mundial."},
  {dia:"11-24", titulo:"Morre Freddie Mercury (1991)", texto:"Em 24 de novembro de 1991, morreu Freddie Mercury, vocalista do Queen, um dia depois de revelar publicamente que vivia com AIDS."},
  {dia:"05-11", titulo:"Morre Bob Marley (1981)", texto:"Em 11 de maio de 1981, morreu Bob Marley, o maior nome do reggae, aos 36 anos."},
  {dia:"07-13", titulo:"Acontece o Live Aid (1985)", texto:"Em 13 de julho de 1985, o megaconcerto Live Aid uniu Londres e Filadélfia para arrecadar fundos contra a fome na Etiópia."},
  {dia:"05-26", titulo:"Sgt. Pepper's é lançado (1967)", texto:"Em 26 de maio de 1967, os Beatles lançaram no Reino Unido \"Sgt. Pepper's Lonely Hearts Club Band\", um marco na produção e na arte de capas de discos."},
];
const GLOSSARIO = [
  {termo:"Síncope", def:"Deslocamento do acento rítmico esperado, dando \"suingue\" à música — presente do samba ao funk."},
  {termo:"Sample", def:"Trecho de uma gravação existente reaproveitado em uma nova música, técnica central no hip-hop e na música eletrônica."},
  {termo:"Groove", def:"A sensação de balanço e fluidez rítmica que faz o corpo querer se mexer junto com a música."},
  {termo:"Riff", def:"Frase musical curta e repetida, geralmente tocada na guitarra ou no baixo, que se torna a marca de uma música."},
  {termo:"Hook", def:"O trecho mais marcante e \"grudento\" de uma canção, feito para ficar na cabeça do ouvinte."},
  {termo:"Breakdown", def:"Momento da música em que a instrumentação se reduz, geralmente antes de um clímax ou virada."},
  {termo:"Cover", def:"Regravação de uma música originalmente lançada por outro artista."},
  {termo:"Mixtape", def:"Coletânea informal de faixas, tradicionalmente usada por artistas de hip-hop para lançar material fora do ciclo dos álbuns oficiais."},
];
const TIMELINE = [
  {decada:"Anos 1950", titulo:"O nascimento do rock e a rádio de massa", social:"Explosão do consumo de discos e rádios entre a juventude do pós-guerra; nos EUA, tensões raciais moldam quem toca o quê e onde.", genres:["Rock and roll","Blues elétrico","Bossa nova (final da década)"]},
  {decada:"Anos 1960", titulo:"Contracultura, direitos civis e psicodelia", social:"Movimento pelos direitos civis nos EUA, contracultura hippie e ditadura militar no Brasil empurram a música para o engajamento político.", genres:["MPB","Tropicália","Rock psicodélico","Soul"]},
  {decada:"Anos 1970", titulo:"Fragmentação de cenas e o nascimento do hip-hop", social:"Crise econômica e abandono urbano no Bronx geram o hip-hop; no Brasil, a censura da ditadura empurra letras para a metáfora.", genres:["Hip-hop","Disco","Rock progressivo","Punk"]},
  {decada:"Anos 1980", titulo:"MTV, sintetizadores e o rock nacional", social:"A MTV muda o consumo de música para o visual; redemocratização no Brasil dá voz a uma nova geração de bandas de rock.", genres:["Pop eletrônico","Rock brasileiro","Reggae","Heavy metal"]},
  {decada:"Anos 1990", titulo:"Grunge, rap nacional e a era do CD", social:"Desilusão da Geração X nos EUA e crescimento da periferia como voz política no Brasil marcam a década.", genres:["Grunge","Rap nacional","R&B contemporâneo","Britpop"]},
  {decada:"Anos 2000", titulo:"A internet muda tudo", social:"Napster e o compartilhamento digital abalam a indústria fonográfica; o funk carioca ganha as ruas.", genres:["Funk carioca","Indie rock","Reggaeton","Emo"]},
  {decada:"Anos 2010", titulo:"Streaming e a globalização instantânea", social:"Spotify e redes sociais tornam qualquer gênero acessível em qualquer lugar do mundo ao mesmo tempo.", genres:["Trap","K-pop","Sertanejo universitário","EDM"]},
  {decada:"Anos 2020", titulo:"Fragmentação de nichos e viralização", social:"TikTok redefine como uma música vira hit; microgêneros nascem e se espalham globalmente em semanas.", genres:["Piseiro","Hyperpop","Drill","Afrobeats"]},
];

/* ===================== ARMAZENAMENTO LOCAL ===================== */
async function storageGet(key){
  try{
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}
async function storageSet(key, value){
  try{ localStorage.setItem(key, JSON.stringify(value)); }catch(e){}
}

/* ===================== TEMA (claro/escuro) ===================== */
const THEME_KEY = 'theme-preference';
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIconSun = document.getElementById('themeIconSun');
const themeIconMoon = document.getElementById('themeIconMoon');

function applyTheme(theme){
  document.documentElement.setAttribute('data-theme', theme);
  if(themeIconSun && themeIconMoon){
    themeIconSun.style.display  = theme === 'dark' ? 'none'  : 'block';
    themeIconMoon.style.display = theme === 'dark' ? 'block' : 'none';
  }
}
(async function initTheme(){
  const saved = await storageGet(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved || (prefersDark ? 'dark' : 'light'));
})();
if(themeToggleBtn){
  themeToggleBtn.addEventListener('click', async ()=>{
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await storageSet(THEME_KEY, next);
    if(currentUser){
      currentUser.preferences.theme = next;
      authRequest('PUT', '/me/preferences', {theme: next});
    }
  });
}

/* ===================== ÍCONES PADRÃO ===================== */
const ARTIST_ICON = 'fa-microphone';
const SONG_ICON = 'fa-music';
const ALBUM_ICON = 'fa-record-vinyl';

function avatarHtml(name, img, iconClass){
  const imgTag = img ? `<img class="avatar-img" src="${img}" alt="${name}" loading="lazy">` : '';
  const iconTag = img ? '' : `<i class="fa-solid ${iconClass} avatar-icon"></i>`;
  return `<span class="avatar">${imgTag}${iconTag}</span>`;
}
function albumCoverHtml(al){
  const imgTag = al.img ? `<img class="avatar-img" src="${al.img}" alt="Capa de ${al.title}" loading="lazy">` : '';
  const iconTag = al.img ? '' : `<i class="fa-solid ${ALBUM_ICON} album-icon"></i>`;
  return `<div class="album-cover" style="background:${al.grad}">${imgTag}${iconTag}${al.img ? '' : `<span class="mono">${al.title}</span>`}</div>`;
}

function initRankAccordion(container){
  container.querySelectorAll('.rank-row').forEach(row=>{
    row.addEventListener('click', ()=>{
      const item = row.closest('.rank-item');
      const panel = item.querySelector('.rank-bio-panel');
      const isOpen = item.classList.contains('open');
      if(isOpen){
        item.classList.remove('open');
        panel.style.maxHeight = null;
      } else {
        item.classList.add('open');
        panel.style.maxHeight = panel.scrollHeight + 'px';
      }
    });
  });
}

/* Render Top Artistas */
const artistList = document.getElementById('artistList');
TOP_ARTISTAS.forEach((a,i)=>{
  artistList.insertAdjacentHTML('beforeend', `
    <div class="rank-item">
      <div class="rank-row">
        <span class="rank-num">${i+1}</span>
        ${avatarHtml(a.name, a.img, ARTIST_ICON)}
        <div><div class="rank-name">${a.name}</div><div class="rank-sub">${a.sub}</div></div>
        <span class="rank-chevron"></span>
      </div>
      <div class="rank-bio-panel"><div class="rank-bio-inner">${a.bio}</div></div>
    </div>`);
});
initRankAccordion(artistList);

/* ===================== PRÉVIAS DE ÁUDIO ===================== */
function spotifyTrackId(musica){
  const achado = (musica.spotify || '').match(/track\/([A-Za-z0-9]+)/);
  return achado ? achado[1] : null;
}
function resetarBotaoPlay(btn){
  if(!btn) return;
  btn.classList.remove('playing');
  btn.querySelector('i').className = 'fa-solid fa-play';
}

const LIMITE_PREVIA_SEG = 30;
const spotifyApiPronta = new Promise(resolve=>{
  window.onSpotifyIframeApiReady = api => resolve(api);
  const tag = document.createElement('script');
  tag.src = 'https://open.spotify.com/embed/iframe-api/v1';
  tag.async = true;
  tag.onerror = () => resolve(null);
  document.head.appendChild(tag);
});

let playerAberto = null;
function fecharPlayerSpotify(){
  if(!playerAberto) return;
  if(playerAberto.controller){ try{ playerAberto.controller.destroy(); }catch(e){} }
  playerAberto.box.classList.remove('open');
  playerAberto.box.innerHTML = '';
  resetarBotaoPlay(playerAberto.btn);
  playerAberto = null;
}

const songList = document.getElementById('songList');
TOP_MUSICAS.forEach((m,i)=>{
  songList.insertAdjacentHTML('beforeend', `
    <div class="rank-item">
      <div class="rank-row">
        ${avatarHtml(m.sub, m.img, SONG_ICON)}
        <div><div class="rank-name">${m.title}</div><div class="rank-sub">${m.sub}</div></div>
        <button type="button" class="play-btn" id="play-${i}" aria-label="Ouvir ${m.title} no Spotify" title="Ouvir no Spotify">
          <i class="fa-solid fa-play"></i>
        </button>
        <span class="rank-chevron"></span>
      </div>
      <div class="spotify-player" id="sp-${i}"></div>
      <div class="rank-bio-panel"><div class="rank-bio-inner">${m.bio}</div></div>
    </div>`);
});
initRankAccordion(songList);

TOP_MUSICAS.forEach((m,i)=>{
  const btn = document.getElementById(`play-${i}`);
  const box = document.getElementById(`sp-${i}`);
  const idSpotify = spotifyTrackId(m);

  btn.addEventListener('click', e=>{
    e.stopPropagation();
    if(!idSpotify){
      const busca = encodeURIComponent(`${m.title} ${m.sub}`);
      window.open(`https://open.spotify.com/search/${busca}/tracks`, '_blank', 'noopener');
      return;
    }
    if(playerAberto && playerAberto.btn === btn){ fecharPlayerSpotify(); return; }
    fecharPlayerSpotify();
    box.innerHTML = '<div></div>';
    box.classList.add('open');
    btn.classList.add('playing');
    btn.querySelector('i').className = 'fa-solid fa-xmark';
    const atual = {btn, box, controller:null};
    playerAberto = atual;

    spotifyApiPronta.then(api=>{
      if(playerAberto !== atual) return;
      if(!api){
        box.innerHTML = `<iframe src="https://open.spotify.com/embed/track/${idSpotify}?utm_source=generator"
          width="100%" height="80" frameborder="0" title="Spotify: ${m.title}"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
        return;
      }
      api.createController(box.firstElementChild,
        {uri:`spotify:track:${idSpotify}`, width:'100%', height:80},
        controller=>{
          if(playerAberto !== atual){ try{ controller.destroy(); }catch(e){} return; }
          atual.controller = controller;
          let cortando = false;
          controller.addListener('playback_update', e=>{
            if(cortando || !e.data) return;
            if(e.data.position >= LIMITE_PREVIA_SEG * 1000){
              cortando = true;
              controller.pause();
              controller.seek(0);
              setTimeout(()=>{ cortando = false; }, 1500);
            }
          });
        });
    });
  });
});

/* Render Álbuns (agora dentro da aba Linha do Tempo) */
function spotifyAlbumUrl(al){
  if(al.spotify) return al.spotify;
  return `https://open.spotify.com/search/${encodeURIComponent(al.title + ' ' + al.artist)}/albums`;
}
const albumGrid = document.getElementById('albumGrid');
ALBUNS.forEach(al=>{
  albumGrid.insertAdjacentHTML('beforeend', `
    <a class="album-card" href="${spotifyAlbumUrl(al)}" target="_blank" rel="noopener" aria-label="Ouvir ${al.title}, de ${al.artist}, no Spotify">
      ${albumCoverHtml(al)}
      <h4>${al.title}</h4>
      <div class="artist">${al.artist}</div>
      <div class="yr">${al.year}</div>
      <div class="why">${al.why}</div>
      <span class="album-listen"><i class="fa-brands fa-spotify"></i> Ouvir no Spotify</span>
    </a>`);
});

/* Render Glossário */
const glossAccordion = document.getElementById('glossAccordion');
GLOSSARIO.forEach((g,i)=>{
  glossAccordion.insertAdjacentHTML('beforeend', `
    <div class="acc-item" id="${i===0 ? 'gloss-1' : ''}">
      <button class="acc-trigger"><span class="num">${String(i+1).padStart(2,'0')}</span><span class="t">${g.termo}</span><span class="plus"></span></button>
      <div class="acc-panel"><div class="acc-panel-inner">${g.def}</div></div>
    </div>`);
});

/* Render Spotify */
document.getElementById('spotifyEmbed').innerHTML =
  `<iframe src="${SPOTIFY_PLAYLIST_EMBED_URL}" width="100%" height="352" frameborder="0"
    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;

/* Efeméride */
(function renderEfemeride(){
  const now = new Date();
  const todayKey = String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
  const item = EFEMERIDES.find(e => e.dia === todayKey);
  const band = document.getElementById('efemerideBand');
  if(!item){ band.style.display = 'none'; return; }
  band.style.display = 'flex';
  band.innerHTML = `
    <svg class="ef-icon" viewBox="0 0 24 24" fill="none" stroke="#f6f3ec" stroke-width="1.6"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3"/></svg>
    <div>
      <span class="ef-label">HOJE NA HISTÓRIA DA MÚSICA</span>
      <h4>${item.titulo}</h4>
      <p>${item.texto}</p>
    </div>`;
})();

/* ===================== NAVEGAÇÃO POR ABAS (com link direto na URL) =====================
   "Sobre Música" é a página inicial (sem botão no menu).
   Cada aba tem um endereço próprio: /#timeline, /#descoberta, /#votacao */
const navButtons = document.querySelectorAll('.main-nav button');
const tabSections = document.querySelectorAll('.tab-section');
const heroSection = document.getElementById('heroSection');
const navMap = {};
navButtons.forEach(b=>navMap[b.dataset.target]=b);

const ABAS_COM_LINK = Object.keys(navMap);
function abaDoEndereco(){
  let h = '';
  try{ h = decodeURIComponent(location.hash.replace(/^#/, '')); }catch(e){}
  return ABAS_COM_LINK.includes(h) ? h : null;
}

function setActiveTab(id){
  fecharPlayerSpotify();
  tabSections.forEach(s=>s.classList.toggle('tab-open', s.id===id));
  Object.values(navMap).forEach(b=>{
    const ativo = b.dataset.target === id;
    b.classList.toggle('active', ativo);
    if(ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if(heroSection) heroSection.style.display = (id==='sobre') ? '' : 'none';
  /* barras da votação crescem de zero toda vez que a aba é aberta */
  if(id === 'votacao') requestAnimationFrame(animarBarrasDaAba);
}
function goToTab(id){
  setActiveTab(id);
  if(location.hash !== '#' + id) history.pushState(null, '', '#' + id);
  document.getElementById(id).scrollIntoView({behavior:'smooth', block:'start'});
}
navButtons.forEach(btn=>{
  btn.addEventListener('click', e=>{
    e.preventDefault();
    goToTab(btn.dataset.target);
  });
});

/* Clique na logo (cabeçalho e rodapé) = voltar para a página inicial */
document.querySelectorAll('.logo').forEach(logo=>{
  logo.addEventListener('click', e=>{
    e.preventDefault();
    setActiveTab('sobre');
    if(location.hash) history.pushState(null, '', location.pathname + location.search);
    window.scrollTo({top:0, behavior:'smooth'});
  });
});

/* Botão voltar/avançar do navegador (e endereço editado à mão) */
window.addEventListener('popstate', ()=>{
  const id = abaDoEndereco() || 'sobre';
  setActiveTab(id);
  if(id === 'sobre') window.scrollTo({top:0});
  else document.getElementById(id).scrollIntoView({block:'start'});
});

/* Abrir direto na aba quando o link já vem com #timeline, #descoberta ou #votacao */
(function abrirAbaDoLink(){
  const id = abaDoEndereco();
  if(!id) return;
  setActiveTab(id);
  requestAnimationFrame(()=> document.getElementById(id).scrollIntoView({block:'start'}));
})();

/* Cards "Sobre Música" */
const aboutCards = document.querySelectorAll('.about-card');
const isMobileView = () => window.matchMedia('(max-width: 768px)').matches;

const paneHome = new Map();
document.querySelectorAll('.pane').forEach(p=>{
  const marker = document.createComment('pane-home');
  p.before(marker);
  paneHome.set(p, marker);
});
function returnPaneHome(p){
  const marker = paneHome.get(p);
  if(marker && marker.nextSibling !== p) marker.after(p);
}
function closeAboutPanes(){
  document.querySelectorAll('.pane').forEach(p=>{
    p.classList.remove('active');
    returnPaneHome(p);
  });
  aboutCards.forEach(c=>c.classList.remove('active'));
}
function switchAboutTab(name){
  document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('active', p.id==='pane-'+name));
}
aboutCards.forEach(card=>{
  card.addEventListener('click', ()=>{
    const targetId = card.dataset.open;
    const pane = targetId.startsWith('genero') ? 'genero' : targetId.startsWith('inst') ? 'inst' : targetId.startsWith('gloss') ? 'gloss' : 'cur';
    const paneEl = document.getElementById('pane-'+pane);
    if(paneEl.classList.contains('active')){
      closeAboutPanes();
      return;
    }
    closeAboutPanes();
    if(isMobileView()) card.after(paneEl);
    switchAboutTab(pane);
    card.classList.add('active');
    const item = document.getElementById(targetId);
    if(item && !item.classList.contains('open')){
      item.querySelector('.acc-trigger').click();
    }
    requestAnimationFrame(()=>{
      (isMobileView() ? card : paneEl).scrollIntoView({behavior:'smooth', block:'start'});
    });
  });
});

/* Accordion genérico */
document.querySelectorAll('.acc-trigger').forEach(trigger=>{
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', ()=>{
    const item = trigger.closest('.acc-item');
    const panel = item.querySelector('.acc-panel');
    const isOpen = item.classList.contains('open');
    item.closest('.accordion').querySelectorAll('.acc-item.open').forEach(other=>{
      other.classList.remove('open');
      other.querySelector('.acc-panel').style.maxHeight = null;
      other.querySelector('.acc-trigger').setAttribute('aria-expanded', 'false');
    });
    if(!isOpen){
      item.classList.add('open');
      panel.style.maxHeight = panel.scrollHeight + 'px';
      trigger.setAttribute('aria-expanded', 'true');
    }
  });
});

/* Linha do tempo */
const timelineTrack = document.getElementById('timelineTrack');
const timelineDetail = document.getElementById('timelineDetail');
function renderTimelineDetail(index){
  const t = TIMELINE[index];
  timelineDetail.innerHTML = `
    <span class="tl-decade">${t.decada.toUpperCase()}</span>
    <h3>${t.titulo}</h3>
    <div class="tl-block">
      <span class="tl-block-label">CONTEXTO SOCIAL</span>
      <p>${t.social}</p>
    </div>
    <div class="tl-block">
      <span class="tl-block-label">GÊNEROS DA ÉPOCA</span>
      <div class="timeline-genres">${t.genres.map(g=>`<span class="timeline-genre-chip">${g}</span>`).join('')}</div>
    </div>`;
}
TIMELINE.forEach((t,i)=>{
  const btn = document.createElement('button');
  btn.className = 'timeline-dot-btn' + (i===0 ? ' active' : '');
  btn.textContent = t.decada;
  btn.addEventListener('click', ()=>{
    timelineTrack.querySelectorAll('.timeline-dot-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    renderTimelineDetail(i);
  });
  timelineTrack.appendChild(btn);
});
renderTimelineDetail(0);

/* ===================== AUTENTICAÇÃO ===================== */
const authListeners = [];
function onAuthChange(fn){ authListeners.push(fn); }
function notifyAuthChange(){
  authListeners.forEach(fn=>{ try{ fn(); }catch(e){ console.error(e); } });
}

const authArea      = document.getElementById('authArea');      // caixa do botão de conta
const contaBtn      = document.getElementById('contaBtn');
const contaMenu     = document.getElementById('contaMenu');
const contaInicial  = contaBtn ? contaBtn.querySelector('.conta-inicial') : null;
const contaIcone    = contaBtn ? contaBtn.querySelector('.conta-ic') : null;
const loginModal    = document.getElementById('loginModal');
const registerModal = document.getElementById('registerModal');
const loginForm     = document.getElementById('loginForm');
const registerForm  = document.getElementById('registerForm');
const regUserHint   = document.getElementById('regUserHint');
const REG_HINT_PADRAO = regUserHint ? regUserHint.textContent : '';
let modalFocoAnterior = null;

/* mesma regra do servidor (auth.py) */
function validarUsernameLocal(u){
  return /^[A-Za-z0-9_.]{3,20}$/.test(u) ? null : 'Use de 3 a 20 caracteres: letras, números, _ ou .';
}
function validarSenhaLocal(p){
  if(p.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
  if(p.length > 128) return 'A senha pode ter no máximo 128 caracteres.';
  return null;
}

/* ----- botão de conta + menu (visitante x logada) ----- */
function renderAuthArea(){
  if(!contaBtn || !contaMenu) return;
  if(currentUser){
    const nome = escapeHtml(currentUser.username);
    contaBtn.classList.add('logada');
    contaBtn.setAttribute('aria-label', 'Conta de @' + currentUser.username);
    contaBtn.title = '@' + currentUser.username;
    contaInicial.textContent = currentUser.username.charAt(0);
    contaInicial.hidden = false;
    contaIcone.style.display = 'none';
    contaMenu.innerHTML = `
      <div class="conta-titulo">@${nome}</div>
      <button type="button" class="conta-acao" role="menuitem" data-auth="votos">Meus votos</button>
      <button type="button" class="conta-acao" role="menuitem" data-auth="cartao">Gerar cartão dos votos</button>
      <div class="conta-sair"><button type="button" class="conta-acao" role="menuitem" data-auth="logout">Sair</button></div>`;
  } else {
    contaBtn.classList.remove('logada');
    contaBtn.setAttribute('aria-label', 'Conta');
    contaBtn.title = 'Conta';
    contaInicial.textContent = '';
    contaInicial.hidden = true;
    contaIcone.style.display = '';
    contaMenu.innerHTML = `
      <p class="conta-sub">Entre para salvar seus votos em qualquer aparelho e para comentar.</p>
      <button type="button" class="conta-cta contorno" role="menuitem" data-auth="login">Fazer login</button>
      <button type="button" class="conta-cta cheio" role="menuitem" data-auth="register">Criar conta</button>`;
  }
  fecharMenuConta(false);
}
function abrirMenuConta(){
  contaMenu.hidden = false;
  contaBtn.setAttribute('aria-expanded', 'true');
  const primeiro = contaMenu.querySelector('button');
  if(primeiro) primeiro.focus();
}
function fecharMenuConta(devolverFoco){
  if(!contaMenu || contaMenu.hidden) return;
  contaMenu.hidden = true;
  contaBtn.setAttribute('aria-expanded', 'false');
  if(devolverFoco) contaBtn.focus();
}

function setUser(user){
  currentUser = user;
  if(user && user.preferences && user.preferences.theme){
    applyTheme(user.preferences.theme);
    storageSet(THEME_KEY, user.preferences.theme);
  }
  renderAuthArea();
}

async function initAuth(){
  const r = await authRequest('GET', '/auth/me');
  setUser(r.ok && r.data.user ? r.data.user : null);
}
const authReady = initAuth();
renderAuthArea();   // já mostra o menu de visitante enquanto o servidor responde

/* ----- modais ----- */
function mostrarErroForm(form, msg){
  const el = form.querySelector('.form-error');
  if(!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
}
function mostrarHintUsername(msg, tipo){
  if(!regUserHint) return;
  regUserHint.textContent = msg;
  regUserHint.classList.toggle('ok', tipo === 'ok');
  regUserHint.classList.toggle('erro', tipo === 'erro');
}
function closeModals(restaurarFoco = true){
  [loginModal, registerModal].forEach(m=>{ if(m) m.hidden = true; });
  [loginForm, registerForm].forEach(f=>{ if(f){ f.reset(); mostrarErroForm(f, ''); } });
  mostrarHintUsername(REG_HINT_PADRAO, '');
  document.body.classList.remove('modal-open');
  if(restaurarFoco && modalFocoAnterior && modalFocoAnterior.focus) modalFocoAnterior.focus();
  modalFocoAnterior = null;
}
function openModal(modal){
  const nenhumAberto = loginModal.hidden && registerModal.hidden;
  const voltarPara = nenhumAberto ? document.activeElement : modalFocoAnterior;
  closeModals(false);
  modalFocoAnterior = voltarPara;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const primeiro = modal.querySelector('input');
  if(primeiro) setTimeout(()=>primeiro.focus(), 30);
}

/* ----- interações do menu da conta ----- */
if(contaBtn && contaMenu){
  contaBtn.addEventListener('click', e=>{
    e.stopPropagation();
    if(contaMenu.hidden) abrirMenuConta(); else fecharMenuConta(true);
  });

  contaMenu.addEventListener('click', async e=>{
    const btn = e.target.closest('[data-auth]');
    if(!btn) return;
    const acao = btn.dataset.auth;
    fecharMenuConta(true);
    if(acao === 'login') openModal(loginModal);
    else if(acao === 'register') openModal(registerModal);
    else if(acao === 'votos'){
      goToTab('votacao');
      setTimeout(()=>{
        const hist = document.getElementById('voteHistory');
        if(hist) hist.scrollIntoView({behavior:'smooth', block:'start'});
      }, 450);
    }
    else if(acao === 'cartao'){
      if(Object.keys(votosAtuais).length) abrirCartao();
      else goToTab('votacao');                 // ainda não votou: leva para a votação
    }
    else if(acao === 'logout'){
      await authRequest('POST', '/auth/logout');
      setUser(null);
      notifyAuthChange();
    }
  });

  /* setas do teclado dentro do menu */
  contaMenu.addEventListener('keydown', e=>{
    if(e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const itens = [...contaMenu.querySelectorAll('button')];
    if(!itens.length) return;
    e.preventDefault();
    const i = itens.indexOf(document.activeElement);
    const prox = e.key === 'ArrowDown' ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
    itens[prox].focus();
  });

  /* clicar fora ou apertar Esc fecha o menu */
  document.addEventListener('click', e=>{
    if(authArea && !authArea.contains(e.target)) fecharMenuConta(false);
  });
  document.addEventListener('keydown', e=>{
    if(e.key === 'Escape' && !contaMenu.hidden) fecharMenuConta(true);
  });
}

[loginModal, registerModal].forEach(modal=>{
  if(!modal) return;
  modal.addEventListener('mousedown', e=>{ if(e.target === modal) closeModals(); });
  modal.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click', ()=>closeModals()));
  modal.querySelectorAll('[data-switch-modal]').forEach(b=>b.addEventListener('click', ()=>{
    openModal(b.dataset.switchModal === 'register' ? registerModal : loginModal);
  }));
});

document.addEventListener('keydown', e=>{
  const aberto = [loginModal, registerModal].find(m=>m && !m.hidden);
  if(!aberto) return;
  if(e.key === 'Escape'){ closeModals(); return; }
  if(e.key === 'Tab'){
    const foco = [...aberto.querySelectorAll('input, button:not([disabled])')];
    if(!foco.length) return;
    const primeiro = foco[0], ultimo = foco[foco.length - 1];
    if(e.shiftKey && document.activeElement === primeiro){ e.preventDefault(); ultimo.focus(); }
    else if(!e.shiftKey && document.activeElement === ultimo){ e.preventDefault(); primeiro.focus(); }
  }
});

/* ----- login ----- */
if(loginForm){
  loginForm.addEventListener('submit', async e=>{
    e.preventDefault();
    const username = loginForm.elements.username.value.trim();
    const password = loginForm.elements.password.value;
    if(!username || !password){ mostrarErroForm(loginForm, 'Informe o nome de usuário e a senha.'); return; }
    const enviar = loginForm.querySelector('button[type="submit"]');
    enviar.disabled = true; enviar.textContent = 'Entrando...';
    const r = await authRequest('POST', '/auth/login', {username, password});
    enviar.disabled = false; enviar.textContent = 'Entrar';
    if(r.ok && r.data.user){
      setUser(r.data.user);
      closeModals(false);
      notifyAuthChange();
    } else {
      mostrarErroForm(loginForm, r.data.error || 'Não foi possível entrar agora.');
    }
  });
}

/* ----- cadastro ----- */
if(registerForm){
  const regUser = registerForm.elements.username;
  regUser.addEventListener('blur', async ()=>{
    const nome = regUser.value.trim();
    if(!nome){ mostrarHintUsername(REG_HINT_PADRAO, ''); return; }
    const erro = validarUsernameLocal(nome);
    if(erro){ mostrarHintUsername(erro, 'erro'); return; }
    const r = await authRequest('GET', '/auth/username-available?u=' + encodeURIComponent(nome));
    if(r.ok){
      if(regUser.value.trim() !== nome) return;   // a pessoa já mudou o texto
      mostrarHintUsername(r.data.available ? 'Nome de usuário disponível ✓' : 'Esse nome de usuário já está em uso.',
                          r.data.available ? 'ok' : 'erro');
    }
  });
  regUser.addEventListener('input', ()=> mostrarHintUsername(REG_HINT_PADRAO, ''));

  registerForm.addEventListener('submit', async e=>{
    e.preventDefault();
    const username = regUser.value.trim();
    const password = registerForm.elements.password.value;
    const erro = validarUsernameLocal(username) || validarSenhaLocal(password);
    if(erro){ mostrarErroForm(registerForm, erro); return; }
    mostrarErroForm(registerForm, '');
    const enviar = registerForm.querySelector('button[type="submit"]');
    enviar.disabled = true; enviar.textContent = 'Criando...';
    const r = await authRequest('POST', '/auth/register', {username, password});
    enviar.disabled = false; enviar.textContent = 'Criar conta';
    if(r.ok && r.data.user){
      setUser(r.data.user);
      closeModals(false);
      notifyAuthChange();
    } else {
      mostrarErroForm(registerForm, r.data.error || 'Não foi possível criar a conta agora.');
    }
  });
}

/* ===================== EXTRAS DA VOTAÇÃO =====================
   1) confete ao votar   2) barras que crescem   3) histórico dos meus votos
   4) cartão "Meus votos da semana" (imagem para os stories) */

/* ----- 1) confete em tons de vinho/bordô ----- */
const CONFETE_CORES = ['#6b1f2e','#8b2635','#a63446','#c0485a','#d9788a','#f6f3ec'];
function dispararConfete(botao){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = botao.getBoundingClientRect();
  const camada = document.createElement('div');
  camada.className = 'confete-camada';
  camada.style.left = (r.left + r.width / 2) + 'px';
  camada.style.top = (r.top + r.height / 2) + 'px';
  for(let i = 0; i < 30; i++){
    const p = document.createElement('span');
    p.className = 'confete';
    const ang = Math.random() * Math.PI * 2;
    const dist = 70 + Math.random() * 120;
    p.style.setProperty('--dx', (Math.cos(ang) * dist) + 'px');
    p.style.setProperty('--dy', (Math.sin(ang) * dist - 50) + 'px');
    p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
    p.style.background = CONFETE_CORES[i % CONFETE_CORES.length];
    p.style.width = (6 + Math.random() * 5) + 'px';
    p.style.height = (8 + Math.random() * 7) + 'px';
    p.style.animationDelay = (Math.random() * 90) + 'ms';
    camada.appendChild(p);
  }
  document.body.appendChild(camada);
  setTimeout(()=>camada.remove(), 1500);
}

/* ----- 2) barras que crescem de zero até o valor ----- */
function animarBarrasDe(container){
  const fills = container.querySelectorAll('.vote-bar-fill');
  if(!fills.length) return;
  const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = 900, PASSO = 90;
  container.dataset.animando = '1';
  fills.forEach((fill, i)=>{
    const alvo = parseInt(fill.dataset.pct || '0', 10);
    const pctEl = fill.closest('.vo-track-wrap').querySelector('.vote-pct');
    if(reduz){
      fill.style.width = alvo + '%';
      pctEl.textContent = alvo + '%';
      return;
    }
    fill.style.transition = 'none';
    fill.style.width = '0%';
    pctEl.textContent = '0%';
    void fill.offsetWidth;                       // força o navegador a registrar o zero
    const atraso = i * PASSO;
    fill.style.transition = `width ${DUR}ms cubic-bezier(.2,.8,.2,1) ${atraso}ms`;
    fill.style.width = alvo + '%';
    const t0 = performance.now() + atraso;
    (function passo(t){
      const k = Math.min(Math.max((t - t0) / DUR, 0), 1);
      pctEl.textContent = Math.round(alvo * (1 - Math.pow(1 - k, 3))) + '%';
      if(k < 1) requestAnimationFrame(passo); else pctEl.textContent = alvo + '%';
    })(performance.now());
  });
  setTimeout(()=>{
    fills.forEach(f=>{ f.style.transition = ''; });
    delete container.dataset.animando;
  }, fills.length * PASSO + DUR + 120);
}
function animarBarrasDaAba(){
  document.querySelectorAll('#voteArtista, #voteMusica').forEach(animarBarrasDe);
}

/* ----- 3) histórico dos meus votos (salvo neste navegador) ----- */
const HIST_KEY = 'historico-votos';
const HIST_MAX = 60;
function histChave(){
  return HIST_KEY + ':' + (currentUser ? currentUser.username.toLowerCase() : 'visitante');
}
async function histLer(){
  const lista = await storageGet(histChave());
  return Array.isArray(lista) ? lista : [];
}
async function histRegistrar(tipo, nome, sub){
  const lista = await histLer();
  lista.push({tipo, nome, sub: sub || '', data: new Date().toISOString()});
  await storageSet(histChave(), lista.slice(-HIST_MAX));
}
function inicioDaSemana(data){
  const d = new Date(data);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));   // segunda-feira
  return d;
}
function rotuloSemana(inicio){
  const hoje = inicioDaSemana(new Date());
  if(inicio.getTime() === hoje.getTime()) return 'Esta semana';
  const passada = new Date(hoje); passada.setDate(passada.getDate() - 7);
  if(inicio.getTime() === passada.getTime()) return 'Semana passada';
  return 'Semana de ' + inicio.toLocaleDateString('pt-BR', {day:'2-digit', month:'short'});
}
async function renderHistorico(){
  const box = document.getElementById('voteHistory');
  if(!box) return;
  const lista = await histLer();
  const temVoto = Object.keys(votosAtuais).length > 0;

  const grupos = new Map();
  lista.slice().reverse().forEach(v=>{
    const ini = inicioDaSemana(v.data);
    const k = ini.getTime();
    if(!grupos.has(k)) grupos.set(k, {ini, itens:[]});
    grupos.get(k).itens.push(v);
  });
  const semanas = [...grupos.values()].slice(0, 12).map(g=>`
    <div class="hist-semana">
      <span class="hist-rotulo">${rotuloSemana(g.ini)}</span>
      <ul>${g.itens.map(v=>`
        <li>
          <i class="fa-solid ${v.tipo === 'artista' ? ARTIST_ICON : SONG_ICON}" aria-hidden="true"></i>
          <span class="hist-nome">${escapeHtml(v.nome)}${v.sub ? `<small>${escapeHtml(v.sub)}</small>` : ''}</span>
          <span class="hist-tipo">${v.tipo === 'artista' ? 'Artista' : 'Música'}</span>
        </li>`).join('')}
      </ul>
    </div>`).join('');

  const botoes = `
    <div class="hist-actions">
      ${temVoto ? '<button type="button" class="hist-btn" data-hist="cartao">Gerar cartão dos meus votos</button>' : ''}
      ${lista.length ? '<button type="button" class="hist-btn ghost" data-hist="limpar">Limpar histórico</button>' : ''}
    </div>`;

  box.innerHTML = `
    <div class="hist-head"><h3>MEUS VOTOS</h3>${botoes}</div>
    ${lista.length ? semanas : '<p class="hist-vazio">Seus votos vão aparecer aqui, semana a semana. Vote em um artista ou em uma música para começar.</p>'}`;
}
const voteHistoryEl = document.getElementById('voteHistory');
if(voteHistoryEl){
  voteHistoryEl.addEventListener('click', async e=>{
    const btn = e.target.closest('[data-hist]');
    if(!btn) return;
    if(btn.dataset.hist === 'cartao') abrirCartao();
    else if(btn.dataset.hist === 'limpar'){
      if(!confirm('Apagar o histórico de votos salvo neste navegador?')) return;
      try{ localStorage.removeItem(histChave()); }catch(err){}
      renderHistorico();
    }
  });
}

/* ----- 4) cartão "MEUS VOTOS DA SEMANA" (imagem 1080x1920 para os stories) -----
   Design "Equalizador": gradiente navy do site, barras de áudio em creme,
   a música e o artista em que a pessoa votou. Usa só as cores do site
   (navy + creme). Se a pessoa votou em apenas uma categoria, a outra
   aparece como "—". Para mexer no visual, edite só gerarCartaoVoto(). */
const CARTAO_BARRAS = [60,110,80,160,120,200,140,180,90,150,70,120,50];   // alturas (x3 no desenho)

/* reduz a fonte até o texto caber na largura máxima */
function ajustarFonte(x, texto, peso, familia, larguraMax, tamInicial, tamMin){
  let tam = tamInicial;
  x.font = `${peso} ${tam}px ${familia}`;
  while(tam > tamMin && x.measureText(texto).width > larguraMax){
    tam -= 2;
    x.font = `${peso} ${tam}px ${familia}`;
  }
  return tam;
}
function retanguloArredondado(x, px, py, w, h, r){
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}
/* texto centralizado com espaço entre as letras (quando o navegador suporta) */
function textoEspacado(x, texto, cx, y, espaco){
  const suporta = 'letterSpacing' in x;
  if(suporta) x.letterSpacing = espaco + 'px';
  x.fillText(texto, suporta ? cx + espaco / 2 : cx, y);
  if(suporta) x.letterSpacing = '0px';
}
function desenharLogoNoCartao(x, cx, y){
  const TAM = 76, FOLGA = 22;
  x.font = '600 46px Fraunces, serif';
  if('letterSpacing' in x) x.letterSpacing = '3px';
  const nome = 'SOM & CULTURA';
  const larguraTexto = x.measureText(nome).width;
  const inicio = cx - (TAM + FOLGA + larguraTexto) / 2;
  x.fillStyle = '#f6f3ec';
  x.beginPath();
  if(x.roundRect) x.roundRect(inicio, y, TAM, TAM, 18); else x.rect(inicio, y, TAM, TAM);
  x.fill();
  x.strokeStyle = '#0b0f1c'; x.lineWidth = 6; x.lineCap = 'round';
  [[3,12,12],[7,8,16],[11,4,20],[15,8,16],[19,12,12]].forEach(([px, y1, y2])=>{
    const bx = inicio + TAM / 2 + (px - 11) * 2.4;
    x.beginPath();
    x.moveTo(bx, y + TAM / 2 + (y1 - 12) * 2.4);
    x.lineTo(bx, y + TAM / 2 + (y2 - 12) * 2.4 + 0.01);
    x.stroke();
  });
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#f6f3ec';
  x.fillText(nome, inicio + TAM + FOLGA, y + 38);
  x.font = '500 20px Inter, sans-serif';
  if('letterSpacing' in x) x.letterSpacing = '2px';
  x.fillStyle = '#9ea2ba';
  x.fillText('MÚSICA. HISTÓRIA. CONEXÃO.', inicio + TAM + FOLGA, y + 68);
  if('letterSpacing' in x) x.letterSpacing = '0px';
}
async function gerarCartaoVoto(){
  const art = votosAtuais.artista, mus = votosAtuais.musica;
  if(!art && !mus) return null;
  try{
    await Promise.all([
      document.fonts.load('600 80px Fraunces'),
      document.fonts.load('500 30px Inter'),
      document.fonts.load('400 30px Inter'),
      document.fonts.load('600 30px Inter'),
    ]);
  }catch(e){}

  const W = 1080, H = 1920, CX = W / 2;
  const SERIF = 'Fraunces, Georgia, serif';
  const SANS = 'Inter, Arial, sans-serif';
  const CREME = '#f3f1ea', SUAVE = '#9ea2ba', PALIDO = '#c7c9d6', NAVY = '#060910';
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');

  /* fundo: gradiente navy-800 -> navy-950 */
  const fundo = x.createLinearGradient(440, 0, 640, H);
  fundo.addColorStop(0, '#141b30');
  fundo.addColorStop(0.7, NAVY);
  fundo.addColorStop(1, NAVY);
  x.fillStyle = fundo;
  x.fillRect(0, 0, W, H);

  /* logo */
  desenharLogoNoCartao(x, CX, 114);

  /* título do cartão */
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = SUAVE;
  x.font = `600 31px ${SANS}`;
  textoEspacado(x, 'MEUS VOTOS DA SEMANA', CX, 336, 8.7);

  /* equalizador: barras em degradê creme -> cinza-azulado */
  const LARG = 33, VAO = 21, BASE = 1017;
  const totalEq = CARTAO_BARRAS.length * LARG + (CARTAO_BARRAS.length - 1) * VAO;
  const x0 = (W - totalEq) / 2;
  CARTAO_BARRAS.forEach((alt, i)=>{
    const h = alt * 3;
    const bx = x0 + i * (LARG + VAO);
    const g = x.createLinearGradient(0, BASE - h, 0, BASE);
    g.addColorStop(0, CREME);
    g.addColorStop(1, SUAVE);
    x.fillStyle = g;
    retanguloArredondado(x, bx, BASE - h, LARG, h, LARG / 2);
    x.fill();
  });

  /* música */
  x.textAlign = 'center';
  x.fillStyle = SUAVE;
  x.font = `600 31px ${SANS}`;
  textoEspacado(x, 'MÚSICA', CX, 1135, 8.7);
  const musNome = mus ? mus.name : '—';
  const musSub = mus ? mus.sub : 'Você ainda não votou';
  x.fillStyle = CREME;
  ajustarFonte(x, musNome, 600, SERIF, 900, 168, 70);
  x.fillText(musNome, CX, 1315);
  x.fillStyle = PALIDO;
  ajustarFonte(x, musSub, 400, SANS, 900, 42, 26);
  x.fillText(musSub, CX, 1385);

  /* artista */
  x.fillStyle = SUAVE;
  x.font = `600 31px ${SANS}`;
  textoEspacado(x, 'ARTISTA', CX, 1500, 8.7);
  const artNome = art ? art.name : '—';
  const artSub = art ? art.sub : 'Você ainda não votou';
  x.fillStyle = CREME;
  ajustarFonte(x, artNome, 600, SERIF, 900, 102, 54);
  x.fillText(artNome, CX, 1625);
  x.fillStyle = PALIDO;
  ajustarFonte(x, artSub, 400, SANS, 900, 42, 26);
  x.fillText(artSub, CX, 1695);

  /* rodapé (no seu PC aparece o endereço do site publicado, não o localhost) */
  const endereco = /^(localhost|127\.0\.0\.1)/.test(location.hostname)
    ? 'som-e-cultura.onrender.com'
    : location.host;
  x.fillStyle = SUAVE;
  x.font = `400 33px ${SANS}`;
  x.fillText(endereco + ' · Vote você também', CX, 1855);

  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}

const cardModal    = document.getElementById('cardModal');
const cardPreview  = document.getElementById('cardPreview');
const cardDownload = document.getElementById('cardDownload');
const cardShare    = document.getElementById('cardShare');
let cartaoUrl = null, cartaoArquivo = null;

async function abrirCartao(){
  if(!cardModal) return;
  const blob = await gerarCartaoVoto();
  if(!blob) return;
  if(cartaoUrl) URL.revokeObjectURL(cartaoUrl);
  cartaoUrl = URL.createObjectURL(blob);
  cartaoArquivo = new File([blob], 'meus-votos-som-e-cultura.png', {type:'image/png'});
  cardPreview.src = cartaoUrl;
  cardDownload.href = cartaoUrl;
  cardShare.hidden = !(navigator.canShare && navigator.canShare({files:[cartaoArquivo]}));
  cardModal.hidden = false;
  document.body.classList.add('modal-open');
}
function fecharCartao(){
  if(!cardModal) return;
  cardModal.hidden = true;
  document.body.classList.remove('modal-open');
}
if(cardModal){
  cardModal.addEventListener('mousedown', e=>{ if(e.target === cardModal) fecharCartao(); });
  cardModal.querySelectorAll('[data-close-card]').forEach(b=>b.addEventListener('click', fecharCartao));
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && !cardModal.hidden) fecharCartao(); });
  cardShare.addEventListener('click', ()=>{
    if(!cartaoArquivo) return;
    navigator.share({files:[cartaoArquivo], title:'Meus votos da semana — Som & Cultura', text:'Vote você também!'}).catch(()=>{});
  });
}

/* Votação */
const VOTE_CONFIGS = {
  artista: {
    tipo: 'artista',
    title: 'VOTE NO ARTISTA DA SEMANA',
    options: [
      {id:'froid', name:'Froid', sub:'Hip-hop', img:''},
      {id:'tyler', name:'Tyler, The Creator', sub:'Hip-hop', img:''},
      {id:'mac', name:'Fleetwood Mac', sub:'Rock/ Pop rock', img:''},
      {id:'milton', name:'Milton Nascimento', sub:'MPB', img:''},
      {id:'lee', name:'Rita Lee', sub:'Rock / MPB', img:''},
    ],
  },
  musica: {
    tipo: 'musica',
    title: 'VOTE NA MÚSICA DA SEMANA',
    options: [
      {id:'homem', name:'Pq homem n chora?', sub:'Froid', img:''},
      {id:'massa', name:'MASSA', sub:'Tyler, The Creator', img:''},
      {id:'rhiannon', name:'Rhiannon', sub:'Fleetwood Mac', img:''},
      {id:'lennon', name:'Para Lennon e McCartney', sub:'Milton Nascimento', img:''},
      {id:'lancaperfume', name:'Lança Perfume', sub:'Rita Lee', img:''},
    ],
  }
};

const voteTimers = {};

async function fetchVoteCounts(cfg){
  const counts = {};
  cfg.options.forEach(o=>{ counts[o.id] = 0; });
  const votosData = await apiGet('/votos');
  if(votosData){
    votosData.filter(v=>v.tipo===cfg.tipo).forEach(v=>{
      const opt = cfg.options.find(o=>o.name===v.item_nome);
      if(opt) counts[opt.id] = v.total;
    });
  }
  return counts;
}

async function renderVoteCard(containerId, cfg, votedKey){
  const container = document.getElementById(containerId);
  let counts = await fetchVoteCounts(cfg);
  await authReady;
  let voted;
  if(currentUser){
    /* logado: o voto vem da conta (vale em qualquer aparelho) */
    const nomeVotado = currentUser.votos && currentUser.votos[cfg.tipo];
    const opcao = nomeVotado && cfg.options.find(o=>o.name===nomeVotado);
    voted = opcao ? opcao.id : null;
  } else {
    voted = await storageGet(votedKey);
    /* voto guardado de uma opção que saiu da votação: a pessoa pode votar de novo */
    if(voted && !cfg.options.some(o=>o.id === voted)) voted = null;
  }
  /* guarda o voto atual (usado pelo cartão dos meus votos) */
  delete votosAtuais[cfg.tipo];
  if(voted){
    const op = cfg.options.find(o=>o.id === voted);
    if(op) votosAtuais[cfg.tipo] = {name: op.name, sub: op.sub};
  }
  let pending = null;

  const cardIcon = cfg.tipo === 'artista' ? ARTIST_ICON : SONG_ICON;
  const optionsHtml = cfg.options.map(o=>`
    <label class="vote-option" data-id="${o.id}">
      <span class="vote-radio"></span>
      ${avatarHtml(o.name, o.img, cardIcon)}
      <span class="vo-text"><span class="vo-name">${o.name}</span><span class="vo-sub">${o.sub}</span></span>
      <span class="vo-track-wrap">
        <span class="vote-bar-track"><span class="vote-bar-fill" id="${containerId}-fill-${o.id}"></span></span>
        <span class="vote-pct" id="${containerId}-pct-${o.id}">0%</span>
      </span>
    </label>`).join('');

  container.innerHTML = `
    <h3>${cfg.title}</h3>
    <div class="vote-options">${optionsHtml}</div>
    <button class="vote-btn" id="${containerId}-submit">Votar</button>
  `;

  function updateBars(){
    const total = cfg.options.reduce((s,o)=>s+(counts[o.id]||0),0);
    cfg.options.forEach(o=>{
      const pct = total ? Math.round((counts[o.id]/total)*100) : 0;
      const fill = document.getElementById(`${containerId}-fill-${o.id}`);
      fill.dataset.pct = pct;                       // valor final (usado pela animação)
      if(container.dataset.animando) return;        // durante a animação, ela cuida da tela
      fill.style.width = pct+'%';
      document.getElementById(`${containerId}-pct-${o.id}`).textContent = pct+'%';
    });
  }
  function setSelected(id){
    container.querySelectorAll('.vote-option').forEach(el=>{
      el.classList.toggle('selected', el.dataset.id===id);
    });
  }
  const submitBtn = document.getElementById(`${containerId}-submit`);

  function lockAsVoted(){
    container.querySelectorAll('.vote-option').forEach(el=>{
      el.classList.add('voted');
      el.style.cursor = 'default';
    });
    container.classList.remove('results-hidden');
    setSelected(voted);
    submitBtn.disabled = true;
    submitBtn.textContent = 'Seu voto foi registrado ✓';
  }

  updateBars();

  if(voteTimers[containerId]) clearInterval(voteTimers[containerId]);
  voteTimers[containerId] = setInterval(async ()=>{
    if(document.hidden) return;
    counts = await fetchVoteCounts(cfg);
    updateBars();
  }, 10000);

  if(voted){
    lockAsVoted();
  } else {
    container.classList.add('results-hidden');
    submitBtn.textContent = 'Votar';
  }

  container.querySelectorAll('.vote-option').forEach(el=>{
    el.addEventListener('click', ()=>{
      if(voted) return;
      pending = el.dataset.id;
      setSelected(pending);
    });
  });

  submitBtn.addEventListener('click', async ()=>{
    if(voted || !pending) return;
    const opt = cfg.options.find(o=>o.id===pending);
    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviando...';
    /* logado: primeiro reserva o voto na conta (1 por categoria) */
    if(currentUser){
      const salvo = currentUser.votos[cfg.tipo];
      if(salvo && !cfg.options.some(o=>o.name === salvo)){
        await authRequest('DELETE', '/me/votos/' + cfg.tipo);   // voto antigo de uma opção que saiu
        delete currentUser.votos[cfg.tipo];
      }
      const reserva = await authRequest('POST', '/me/votos', {tipo: cfg.tipo, item_nome: opt.name});
      if(reserva.status === 409){
        currentUser.votos[cfg.tipo] = currentUser.votos[cfg.tipo] || opt.name;
        container.classList.remove('results-hidden');
        submitBtn.textContent = 'Você já votou nesta categoria';
        return;
      }
      if(!reserva.ok){
        submitBtn.disabled = false;
        submitBtn.textContent = 'Votar';
        alert(reserva.data.error || 'Não foi possível registrar seu voto agora. Tente novamente em instantes.');
        return;
      }
    }
    const result = await apiPost('/votos', {tipo: cfg.tipo, item_nome: opt.name});
    if(result && result.success){
      counts[pending] = (counts[pending] || 0) + 1;
      voted = pending;
      await storageSet(votedKey, voted);
      if(currentUser) currentUser.votos[cfg.tipo] = opt.name;
      votosAtuais[cfg.tipo] = {name: opt.name, sub: opt.sub};
      await histRegistrar(cfg.tipo, opt.name, opt.sub);
      updateBars();
      lockAsVoted();
      /* comemoração: confete bordô + botão que "pulsa" + barras crescendo */
      submitBtn.classList.add('votou');
      dispararConfete(submitBtn);
      animarBarrasDe(container);
      renderHistorico();
    } else {
      if(currentUser) authRequest('DELETE', '/me/votos/' + cfg.tipo);   // desfaz a reserva
      submitBtn.disabled = false;
      submitBtn.textContent = 'Votar';
      alert('Não foi possível registrar seu voto agora. O servidor pode estar iniciando — aguarde alguns segundos e tente novamente.');
    }
  });
}

/* Imagens via Spotify oEmbed */
const thumbCache = {};
function spotifyThumb(url){
  if(!url) return Promise.resolve('');
  const limpo = url.split('?')[0];
  if(!thumbCache[limpo]){
    thumbCache[limpo] = fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(limpo))
      .then(r => r.ok ? r.json() : null)
      .then(d => (d && d.thumbnail_url) || '')
      .catch(() => '');
  }
  return thumbCache[limpo];
}
function trocarAvatar(avatarEl, src, alt){
  if(!avatarEl || !src) return;
  avatarEl.innerHTML = `<img class="avatar-img" src="${src}" alt="${alt}" loading="lazy">`;
}
function trocarCapaAlbum(coverEl, src, alt){
  if(!coverEl || !src) return;
  const icone = coverEl.querySelector('.album-icon');
  if(icone) icone.remove();
  const titulo = coverEl.querySelector('.mono');
  if(titulo) titulo.remove();
  coverEl.classList.add('tem-capa');
  coverEl.style.position = 'relative';
  coverEl.style.padding = '0';
  coverEl.style.overflow = 'hidden';
  coverEl.insertAdjacentHTML('afterbegin',
    `<img src="${src}" alt="${alt}" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;">`);
}

const imagensPorNome = {};

async function carregarImagensSpotify(){
  const tarefas = [];
  TOP_ARTISTAS.forEach((a,i)=>{
    if(a.img) return;
    tarefas.push(spotifyThumb(ARTISTAS_SPOTIFY[a.name]).then(src=>{
      if(!src) return;
      imagensPorNome['artista:' + a.name] = src;
      trocarAvatar(artistList.querySelectorAll('.rank-item')[i].querySelector('.avatar'), src, a.name);
    }));
  });
  TOP_MUSICAS.forEach((m,i)=>{
    if(m.img) return;
    tarefas.push(spotifyThumb(m.spotify).then(src=>{
      if(!src) return;
      imagensPorNome['musica:' + m.title] = src;
      trocarAvatar(songList.querySelectorAll('.rank-item')[i].querySelector('.avatar'), src, m.title);
    }));
  });
  ALBUNS.forEach((al,i)=>{
    if(al.img) return;
    tarefas.push(spotifyThumb(al.spotify).then(src=>{
      trocarCapaAlbum(albumGrid.querySelectorAll('.album-card')[i].querySelector('.album-cover'), src, 'Capa de ' + al.title);
    }));
  });
  await Promise.all(tarefas);
}

function aplicarImagensNaVotacao(){
  [['voteArtista', VOTE_CONFIGS.artista, 'artista:'], ['voteMusica', VOTE_CONFIGS.musica, 'musica:']].forEach(([id, cfg, prefixo])=>{
    cfg.options.forEach(o=>{
      const el = document.querySelector(`#${id} .vote-option[data-id="${o.id}"] .avatar`);
      trocarAvatar(el, imagensPorNome[prefixo + o.name], o.name);
    });
  });
}

function renderVoteCards(){
  return Promise.all([
    renderVoteCard('voteArtista', VOTE_CONFIGS.artista, 'user-voted-artista'),
    renderVoteCard('voteMusica', VOTE_CONFIGS.musica, 'user-voted-musica'),
  ]);
}
Promise.all([renderVoteCards(), carregarImagensSpotify()]).then(()=>{
  aplicarImagensNaVotacao();
  renderHistorico();
});

/* ao entrar/sair, os votos mostrados passam a ser os da conta (ou do aparelho) */
onAuthChange(()=>{
  renderVoteCards().then(()=>{
    aplicarImagensNaVotacao();
    renderHistorico();
  });
});

/* escapeHtml */
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ===================== COMENTÁRIOS & INDICAÇÕES (favoritos) =====================
   Só quem tem conta comenta. Quem não está logado vê um aviso com os botões
   "Fazer login" e "Criar conta" no lugar do formulário.
   Quem está logado escolhe aparecer com o @usuário ou com um apelido. */
const FAVORITOS = {
  musica:  {botao:'Sua música favorita',  placeholder:'Qual é a sua música favorita?'},
  artista: {botao:'Seu artista favorito', placeholder:'Quem é o seu artista favorito?'},
  album:   {botao:'Seu álbum favorito',   placeholder:'Qual é o seu álbum favorito?'},
};
const favButtons  = document.getElementById('favButtons');
const favSections = document.getElementById('favSections');

/* ----- como a pessoa aparece nos comentários: @usuário ou apelido ----- */
const nameControls = [];
let authPronto = false;   // vira true quando o servidor já disse se há alguém logado

function opcoesDeNome(){
  if(!currentUser) return [];
  return [
    {v:'user', t:'@' + currentUser.username},
    {v:'nick', t:'Usar um apelido'},
  ];
}
function refreshNameModes(){
  const prefs = (currentUser && currentUser.preferences) || {};
  const opcoes = opcoesDeNome();
  const padrao = opcoes.some(o=>o.v === prefs.comment_mode) ? prefs.comment_mode : 'user';
  nameControls.forEach(({modeEl, nickEl, formEl, gateEl})=>{
    if(!authPronto){            // ainda não sabemos se há alguém logado: não mostra nada (evita piscar)
      formEl.hidden = true;
      gateEl.hidden = true;
      return;
    }
    formEl.hidden = !currentUser;
    gateEl.hidden = !!currentUser;
    if(!currentUser) return;
    modeEl.innerHTML = opcoes.map(o=>`<option value="${o.v}">${escapeHtml(o.t)}</option>`).join('');
    modeEl.value = padrao;
    if(prefs.comment_nick && !nickEl.value) nickEl.value = prefs.comment_nick;
    nickEl.hidden = modeEl.value !== 'nick';
  });
}
function aplicarModoEmTodos(modo){
  nameControls.forEach(({modeEl, nickEl})=>{
    modeEl.value = modo;
    nickEl.hidden = modo !== 'nick';
  });
}
function salvarPrefsComentario(campos){
  if(!currentUser) return;
  Object.assign(currentUser.preferences, campos);
  authRequest('PUT', '/me/preferences', campos);
}
function nomeEscolhido(modeEl, nickEl){
  if(!currentUser) return {erro:'Entre na sua conta para comentar.'};
  if(modeEl.value === 'nick'){
    const nick = nickEl.value.trim().replace(/\s+/g, ' ');
    if(nick.length < 2) return {erro:'Escolha um apelido com pelo menos 2 caracteres.'};
    if(nick.startsWith('@')) return {erro:'O apelido não pode começar com @ (formato reservado para usuários).'};
    return {nome: nick};
  }
  return {nome: '@' + currentUser.username};
}
function mostrarMsgComentario(el, msg){
  el.textContent = msg || '';
  el.hidden = !msg;
}
onAuthChange(refreshNameModes);
authReady.then(()=>{ authPronto = true; refreshNameModes(); });

async function loadFavoritos(tipo, listEl){
  const itens = await apiGet('/favoritos/' + tipo);
  listEl.innerHTML = '';
  if(!itens){
    listEl.innerHTML = '<li class="c-vazio">Não foi possível carregar os comentários agora. Tente novamente em instantes.</li>';
    return;
  }
  if(!itens.length){
    listEl.innerHTML = '<li class="c-vazio">Ainda não há comentários aqui. Seja a primeira pessoa a comentar!</li>';
    return;
  }
  itens.forEach(c=>{
    listEl.insertAdjacentHTML('beforeend', `
      <li>
        <div class="c-head"><span class="c-name">${escapeHtml(c.nome)}</span></div>
        <div class="c-text">${escapeHtml(c.texto)}</div>
      </li>`);
  });
}

if(favButtons && favSections){
  Object.entries(FAVORITOS).forEach(([tipo, cfg])=>{
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fav-btn';
    btn.textContent = cfg.botao;
    favButtons.appendChild(btn);

    const sec = document.createElement('div');
    sec.className = 'fav-section';
    sec.hidden = true;
    sec.innerHTML = `
      <div class="comment-gate" hidden>
        <p>Entre na sua conta para comentar. Você pode aparecer com o seu @usuário ou com um apelido.</p>
        <div class="gate-actions">
          <button type="button" class="conta-cta contorno" data-gate="login">Fazer login</button>
          <button type="button" class="conta-cta cheio" data-gate="register">Criar conta</button>
        </div>
      </div>
      <form class="comment-form" hidden>
        <textarea placeholder="${cfg.placeholder}" required></textarea>
        <div class="comment-form-row">
          <select class="name-mode" aria-label="Como você quer aparecer no comentário"></select>
          <input type="text" class="nick-input" placeholder="Seu apelido" maxlength="24" autocomplete="off" hidden>
          <button type="submit" class="btn">Enviar</button>
        </div>
        <p class="comment-msg" role="alert" hidden></p>
      </form>
      <ul class="comment-list"></ul>`;
    favSections.appendChild(sec);

    const form   = sec.querySelector('form');
    const gate   = sec.querySelector('.comment-gate');
    const textEl = sec.querySelector('textarea');
    const modeEl = sec.querySelector('.name-mode');
    const nickEl = sec.querySelector('.nick-input');
    const msgEl  = sec.querySelector('.comment-msg');
    nameControls.push({modeEl, nickEl, formEl: form, gateEl: gate});
    refreshNameModes();
    modeEl.addEventListener('change', ()=>{
      aplicarModoEmTodos(modeEl.value);
      salvarPrefsComentario({comment_mode: modeEl.value});
    });
    gate.addEventListener('click', e=>{
      const b = e.target.closest('[data-gate]');
      if(!b) return;
      openModal(b.dataset.gate === 'register' ? registerModal : loginModal);
    });
    const listEl = sec.querySelector('.comment-list');
    loadFavoritos(tipo, listEl);

    function abrirSecao(){
      favSections.querySelectorAll('.fav-section').forEach(s=> s.hidden = true);
      favButtons.querySelectorAll('.fav-btn').forEach(b=> b.classList.remove('active'));
      sec.hidden = false;
      btn.classList.add('active');
    }
    btn.addEventListener('click', abrirSecao);
    if(favButtons.children.length === 1) abrirSecao();

    form.addEventListener('submit', async e=>{
      e.preventDefault();
      if(!currentUser){ openModal(loginModal); return; }
      const texto = textEl.value.trim();
      if(!texto) return;
      const escolha = nomeEscolhido(modeEl, nickEl);
      if(escolha.erro){ mostrarMsgComentario(msgEl, escolha.erro); return; }
      mostrarMsgComentario(msgEl, '');
      const nome = escolha.nome;
      const enviar = form.querySelector('button[type="submit"]');
      enviar.disabled = true;
      const r = await authRequest('POST', '/favoritos/' + tipo, {nome, texto});
      enviar.disabled = false;
      if(r.ok && r.data.success){
        textEl.value = '';
        if(modeEl.value === 'nick') salvarPrefsComentario({comment_nick: nickEl.value.trim()});
        loadFavoritos(tipo, listEl);
      } else if(r.status === 401){
        /* a sessão expirou: volta para o aviso e abre o login */
        setUser(null);
        notifyAuthChange();
        openModal(loginModal);
      } else {
        mostrarMsgComentario(msgEl, r.data.error || 'Não foi possível enviar seu comentário agora. Tente novamente em instantes.');
      }
    });
  });
}

/* ===================== DISCO DO HERO: clique para girar/pausar ===================== */
(function(){
  const disco = document.querySelector('.hero-art');
  if(!disco) return;
  function alternar(){
    const pausado = disco.classList.toggle('paused');
    disco.setAttribute('aria-pressed', pausado ? 'false' : 'true');
  }
  disco.addEventListener('click', alternar);
  disco.addEventListener('keydown', e=>{
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); alternar(); }
  });
})();